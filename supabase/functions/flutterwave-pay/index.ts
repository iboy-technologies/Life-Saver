// Supabase Edge Function: flutterwave-pay
// Deploy with: supabase functions deploy flutterwave-pay --no-verify-jwt
// Set secret: supabase secrets set FLW_SECRET_KEY=FLWSECK_TEST-...

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    const flwSecret = Deno.env.get('FLW_SECRET_KEY');
    if (!flwSecret) {
      return new Response(
        JSON.stringify({ error: 'FLW_SECRET_KEY is not configured in Supabase Edge Function secrets.' }),
        { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
      );
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL')!;
    const supabaseServiceKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
    const supabase = createClient(supabaseUrl, supabaseServiceKey);

    const body = await req.json();
    const { action } = body;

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

      const txRef = `LS-FAC-${fac.id.slice(0, 8)}-${Date.now()}`;
      const flwRes = await fetch('https://api.flutterwave.com/v3/payments', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${flwSecret}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          tx_ref: txRef,
          amount: Number(fac.total_amount),
          currency: fac.currency || 'USD',
          redirect_url: redirectUrl,
          payment_options: 'card,mobilemoneyuganda,mobilemoneykenya,mobilemoneyrwanda,mobilemoneyghana,ussd,banktransfer',
          customer: {
            email: payerEmail || 'sponsor@lifesaver.org',
            phonenumber: payerPhone || '',
            name: payerName || 'Life-Saver Sponsor',
          },
          customizations: {
            title: 'Life-Saver Donor Facilitation',
            description: `Hospital-audited donor welfare & travel facilitation (${fac.id.slice(0, 8)})`,
          },
          meta: {
            facilitation_id: fac.id,
            payer_name: payerName || 'Sponsor',
          },
        }),
      });

      const flwJson = await flwRes.json();
      if (flwJson.status !== 'success' || !flwJson.data?.link) {
        return new Response(
          JSON.stringify({ error: flwJson.message || 'Failed to create Flutterwave checkout link.' }),
          { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } }
        );
      }

      return new Response(JSON.stringify({ link: flwJson.data.link, txRef }), {
        headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      });
    }

    if (action === 'verify') {
      const { transactionId, facilitationId } = body;
      const verifyRes = await fetch(`https://api.flutterwave.com/v3/transactions/${transactionId}/verify`, {
        headers: { Authorization: `Bearer ${flwSecret}` },
      });
      const verifyJson = await verifyRes.json();

      if (verifyJson.status !== 'success' || verifyJson.data?.status !== 'successful') {
        return new Response(JSON.stringify({ error: 'Payment not verified as successful.' }), {
          status: 400,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      const tx = verifyJson.data;
      const targetId = facilitationId || tx.meta?.facilitation_id;
      const now = new Date().toISOString();

      const { error: updateErr } = await supabase
        .from('donor_facilitations')
        .update({
          status: 'funded',
          payment_method: `flutterwave_${tx.payment_type || 'momo_card'}`,
          payment_reference: String(tx.flw_ref || tx.tx_ref || transactionId),
          paid_by_name: tx.customer?.name || tx.meta?.payer_name || 'Flutterwave Payer',
          cleared_at: now,
          updated_at: now,
        })
        .eq('id', targetId);

      if (updateErr) {
        return new Response(JSON.stringify({ error: updateErr.message }), {
          status: 500,
          headers: { ...corsHeaders, 'Content-Type': 'application/json' },
        });
      }

      return new Response(JSON.stringify({ verified: true, reference: tx.flw_ref || tx.tx_ref }), {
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
