// Supabase Edge Function: paypal-pay (PayPal REST API v2 Orders)
// Supports Facilitation clearance + Public Financial Donations (PayPal, Visa, Mastercard)
// Secrets: PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET, PAYPAL_ENV ('sandbox' | 'live')

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

const USD_RATES: Record<string, number> = {
  USD: 1,
  UGX: 3700,
  NGN: 1550,
  KES: 130,
  ZAR: 18,
  INR: 84,
  PHP: 58,
  MXN: 20,
  BRL: 5.8,
  COP: 4200,
  MYR: 4.4,
  AED: 3.67,
};

function getPayPalBaseUrl(): string {
  const env = (Deno.env.get('PAYPAL_ENV') || 'sandbox').toLowerCase();
  return env === 'live'
    ? 'https://api-m.paypal.com'
    : 'https://api-m.sandbox.paypal.com';
}

async function getPayPalAccessToken(baseUrl: string, clientId: string, clientSecret: string): Promise<string> {
  const auth = btoa(`${clientId}:${clientSecret}`);
  const res = await fetch(`${baseUrl}/v1/oauth2/token`, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${auth}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
  });
  const json = await res.json();
  if (!json.access_token) {
    throw new Error(json.error_description || 'Failed to authenticate with PayPal.');
  }
  return json.access_token;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const clientId = Deno.env.get('PAYPAL_CLIENT_ID');
    const clientSecret = Deno.env.get('PAYPAL_CLIENT_SECRET');
    if (!clientId || !clientSecret) {
      return new Response(
        JSON.stringify({ error: 'PAYPAL_CLIENT_ID / PAYPAL_CLIENT_SECRET are not configured in Supabase secrets.' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const baseUrl = getPayPalBaseUrl();
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const body = await req.json().catch(() => ({}));
    const { action } = body;

    if (action === 'initiate') {
      const { facilitationId, redirectUrl } = body;

      const { data: fac, error: facErr } = await supabase
        .from('donor_facilitations')
        .select('*')
        .eq('id', facilitationId)
        .single();

      if (facErr || !fac) {
        return new Response(JSON.stringify({ error: facErr?.message || 'Facilitation record not found.' }), {
          status: 404,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      if (!['approved', 'submitted'].includes(fac.status)) {
        return new Response(JSON.stringify({ error: 'Quotation must be approved before payment.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const currency = (fac.currency || 'USD').toUpperCase();
      const rate = USD_RATES[currency] || 1;
      const usdAmount = Math.max(1, Number(fac.total_amount) / rate).toFixed(2);

      const token = await getPayPalAccessToken(baseUrl, clientId, clientSecret);
      const orderRes = await fetch(`${baseUrl}/v2/checkout/orders`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          intent: 'CAPTURE',
          purchase_units: [
            {
              reference_id: fac.id,
              description: `Life-Saver Donor Facilitation (${fac.id.slice(0, 8)})`,
              amount: { currency_code: 'USD', value: usdAmount },
            },
          ],
          application_context: {
            brand_name: 'Life-Saver',
            user_action: 'PAY_NOW',
            return_url: `${redirectUrl}&paypal_status=success`,
            cancel_url: `${redirectUrl}&paypal_status=cancelled`,
          },
        }),
      });

      const orderJson = await orderRes.json();
      const approveLink = orderJson.links?.find((l: { rel: string; href: string }) => l.rel === 'approve')?.href;

      if (!approveLink) {
        return new Response(
          JSON.stringify({ error: orderJson.message || 'Failed to create PayPal checkout order.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      return new Response(JSON.stringify({ link: approveLink, orderId: orderJson.id }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'verify') {
      const { orderId, facilitationId, payerName } = body;
      if (!orderId) {
        return new Response(JSON.stringify({ error: 'Missing PayPal orderId.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const token = await getPayPalAccessToken(baseUrl, clientId, clientSecret);
      const captureRes = await fetch(`${baseUrl}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
      const captureJson = await captureRes.json();

      if (captureJson.status !== 'COMPLETED') {
        return new Response(
          JSON.stringify({ verified: false, status: captureJson.status || 'FAILED' }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const captureId = captureJson.purchase_units?.[0]?.payments?.captures?.[0]?.id || orderId;
      const paypalPayer =
        captureJson.payer?.name
          ? `${captureJson.payer.name.given_name || ''} ${captureJson.payer.name.surname || ''}`.trim()
          : payerName || 'PayPal Payer';

      if (facilitationId) {
        const now = new Date().toISOString();
        await supabase
          .from('donor_facilitations')
          .update({
            status: 'funded',
            payment_method: 'paypal_card',
            payment_reference: String(captureId),
            paid_by_name: paypalPayer,
            cleared_at: now,
            updated_at: now,
          })
          .eq('id', facilitationId);
      }

      return new Response(JSON.stringify({ verified: true, reference: captureId }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'donate-initiate') {
      const { amountUsd, cause, donorName, donorEmail, message, redirectUrl } = body;
      const amount = Math.max(1, Number(amountUsd) || 0);
      if (amount < 1) {
        return new Response(JSON.stringify({ error: 'Minimum donation is $1 USD.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const { data: donation, error: donErr } = await supabase
        .from('financial_donations')
        .insert({
          donor_name: (donorName || '').trim() || 'Anonymous Supporter',
          donor_email: (donorEmail || '').trim() || null,
          cause: cause || 'general_welfare',
          amount_usd: amount,
          message: (message || '').trim() || null,
          status: 'pending',
        })
        .select('*')
        .single();

      if (donErr || !donation) {
        return new Response(JSON.stringify({ error: donErr?.message || 'Could not record donation.' }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const token = await getPayPalAccessToken(baseUrl, clientId, clientSecret);
      const separator = redirectUrl.includes('?') ? '&' : '?';
      const baseRedirect = `${redirectUrl}${separator}donation_id=${donation.id}`;

      const orderRes = await fetch(`${baseUrl}/v2/checkout/orders`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          intent: 'CAPTURE',
          purchase_units: [
            {
              reference_id: donation.id,
              description: `Life-Saver Financial Support (${cause || 'general_welfare'})`,
              amount: { currency_code: 'USD', value: amount.toFixed(2) },
            },
          ],
          application_context: {
            brand_name: 'Life-Saver',
            user_action: 'PAY_NOW',
            return_url: `${baseRedirect}&paypal_status=success`,
            cancel_url: `${baseRedirect}&paypal_status=cancelled`,
          },
        }),
      });

      const orderJson = await orderRes.json();
      const approveLink = orderJson.links?.find((l: { rel: string; href: string }) => l.rel === 'approve')?.href;

      if (!approveLink) {
        return new Response(
          JSON.stringify({ error: orderJson.message || 'Failed to create PayPal donation order.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      return new Response(JSON.stringify({ link: approveLink, orderId: orderJson.id, donationId: donation.id }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'donate-verify') {
      const { orderId, donationId } = body;
      if (!orderId || !donationId) {
        return new Response(JSON.stringify({ error: 'Missing orderId or donationId.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const token = await getPayPalAccessToken(baseUrl, clientId, clientSecret);
      const captureRes = await fetch(`${baseUrl}/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
      });
      const captureJson = await captureRes.json();

      if (captureJson.status !== 'COMPLETED') {
        return new Response(
          JSON.stringify({ verified: false, status: captureJson.status || 'FAILED' }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      const captureId = captureJson.purchase_units?.[0]?.payments?.captures?.[0]?.id || orderId;
      const now = new Date().toISOString();

      await supabase
        .from('financial_donations')
        .update({
          status: 'completed',
          payment_reference: String(captureId),
          completed_at: now,
        })
        .eq('id', donationId);

      return new Response(JSON.stringify({ verified: true, reference: captureId }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    return new Response(JSON.stringify({ error: 'Invalid action' }), {
      status: 400,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  } catch (err) {
    return new Response(JSON.stringify({ error: String(err) }), {
      status: 500,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });
  }
});
