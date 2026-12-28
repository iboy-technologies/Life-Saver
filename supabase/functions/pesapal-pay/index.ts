// Supabase Edge Function: pesapal-pay (Pesapal API 3.0)
// Supports MTN Mobile Money, Airtel Money, M-Pesa, Visa, and Mastercard
// Secrets: PESAPAL_CONSUMER_KEY, PESAPAL_CONSUMER_SECRET, PESAPAL_ENV ('sandbox' | 'live')

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function getPesapalBaseUrl(): string {
  const env = (Deno.env.get('PESAPAL_ENV') || 'sandbox').toLowerCase();
  return env === 'live'
    ? 'https://pay.pesapal.com/v3'
    : 'https://cybqa.pesapal.com/pesapalv3';
}

async function getPesapalToken(baseUrl: string, consumerKey: string, consumerSecret: string): Promise<string> {
  const res = await fetch(`${baseUrl}/api/Auth/RequestToken`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
    body: JSON.stringify({ consumer_key: consumerKey, consumer_secret: consumerSecret }),
  });
  const json = await res.json();
  if (!json.token) {
    throw new Error(json.error?.message || 'Failed to authenticate with Pesapal.');
  }
  return json.token;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const consumerKey = Deno.env.get('PESAPAL_CONSUMER_KEY');
    const consumerSecret = Deno.env.get('PESAPAL_CONSUMER_SECRET');
    if (!consumerKey || !consumerSecret) {
      return new Response(
        JSON.stringify({ error: 'PESAPAL_CONSUMER_KEY / PESAPAL_CONSUMER_SECRET are not configured in Supabase secrets.' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const baseUrl = getPesapalBaseUrl();
    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const url = new URL(req.url);
    const body = req.method === 'POST' ? await req.json().catch(() => ({})) : {};
    const action = body.action || url.searchParams.get('action');

    if (action === 'initiate') {
      const { facilitationId, payerName, payerEmail, payerPhone, redirectUrl } = body;

      const { data: fac, error: facErr } = await supabase
        .from('donor_facilitations')
        .select('*')
        .eq('id', facilitationId)
        .single();

      if (facErr || !fac) {
        return new Response(JSON.stringify({ error: 'Facilitation record not found.' }), {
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

      const token = await getPesapalToken(baseUrl, consumerKey, consumerSecret);

      // Register IPN callback URL
      const ipnRes = await fetch(`${baseUrl}/api/URLSetup/RegisterIPN`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          url: `${supabaseUrl}/functions/v1/pesapal-pay?action=ipn`,
          ipn_notification_type: 'GET',
        }),
      });
      const ipnJson = await ipnRes.json();
      if (!ipnJson.ipn_id) {
        return new Response(JSON.stringify({ error: 'Failed to register Pesapal IPN.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const merchantRef = `LSFAC-${fac.id.slice(0, 8)}-${Date.now()}`;
      const orderRes = await fetch(`${baseUrl}/api/Transactions/SubmitOrderRequest`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          id: merchantRef,
          currency: fac.currency || 'UGX',
          amount: Number(fac.total_amount),
          description: `Life-Saver Donor Facilitation (${fac.id.slice(0, 8)})`,
          callback_url: redirectUrl,
          notification_id: ipnJson.ipn_id,
          billing_address: {
            email_address: payerEmail || 'sponsor@lifesaver.org',
            phone_number: payerPhone || '',
            first_name: payerName || 'Life-Saver Sponsor',
          },
        }),
      });

      const orderJson = await orderRes.json();
      if (!orderJson.redirect_url) {
        return new Response(
          JSON.stringify({ error: orderJson.error?.message || 'Failed to create Pesapal checkout link.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      return new Response(
        JSON.stringify({ link: orderJson.redirect_url, orderTrackingId: orderJson.order_tracking_id }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    if (action === 'verify' || action === 'ipn') {
      const orderTrackingId = body.orderTrackingId || url.searchParams.get('OrderTrackingId');
      const facilitationId = body.facilitationId;
      if (!orderTrackingId) {
        return new Response(JSON.stringify({ error: 'Missing OrderTrackingId' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const token = await getPesapalToken(baseUrl, consumerKey, consumerSecret);
      const statusRes = await fetch(
        `${baseUrl}/api/Transactions/GetTransactionStatus?orderTrackingId=${encodeURIComponent(orderTrackingId)}`,
        {
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
        }
      );
      const statusJson = await statusRes.json();

      if (statusJson.status_code !== 1 && statusJson.payment_status_description !== 'Completed') {
        return new Response(
          JSON.stringify({
            verified: false,
            status: statusJson.payment_status_description || 'Pending',
          }),
          { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      if (facilitationId) {
        const now = new Date().toISOString();
        await supabase
          .from('donor_facilitations')
          .update({
            status: 'funded',
            payment_method: `pesapal_${(statusJson.payment_method || 'momo_card').toLowerCase().replace(/\s+/g, '_')}`,
            payment_reference: String(statusJson.confirmation_code || orderTrackingId),
            cleared_at: now,
            updated_at: now,
          })
          .eq('id', facilitationId);
      }

      return new Response(
        JSON.stringify({
          verified: true,
          reference: statusJson.confirmation_code || orderTrackingId,
        }),
        { headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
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
