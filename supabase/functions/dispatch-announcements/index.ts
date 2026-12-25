import { createClient } from 'npm:@supabase/supabase-js@2.49.1';

const headers = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info', 'Content-Type': 'application/json' };
Deno.serve(async request => {
  if (request.method === 'OPTIONS') return new Response(null, { headers });
  if (request.method !== 'POST') return new Response('Method not allowed', { status: 405, headers });
  const url = Deno.env.get('SUPABASE_URL')!;
  const bearer = request.headers.get('Authorization') || '';
  const caller = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, { global: { headers: { Authorization: bearer } } });
  const { data: identity, error: authError } = await caller.auth.getUser();
  const { data: permitted, error: roleError } = await caller.rpc('is_admin');
  if (authError || !identity.user || roleError || permitted !== true) return new Response(JSON.stringify({ error: 'Administrator access required' }), { status: 403, headers });
  const service = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  try {
    const { data: jobs, error } = await service.rpc('claim_announcement_push_jobs');
    if (error) throw error;
    let accepted = 0;
    for (const job of jobs || []) {
      try {
        const { data: live, error: liveError } = await service.from('announcements').select('id,is_published').eq('id', job.announcement_id).maybeSingle();
        if (liveError) throw liveError;
        if (!live?.is_published) { await service.from('announcement_push_jobs').update({ status: 'cancelled' }).eq('id', job.id); continue; }
        const { data: tokens, error: tokenError } = await service.from('device_push_tokens').select('token');
        if (tokenError) throw tokenError;
        if (!tokens?.length) { await service.from('announcement_push_jobs').update({ status: 'pending', attempts: 0, last_error: 'No registered devices yet' }).eq('id', job.id); continue; }
        const { data: sent, error: sentError } = await service.from('announcement_push_deliveries').select('token').eq('job_id', job.id).eq('status', 'accepted');
        if (sentError) throw sentError;
        const done = new Set((sent || []).map(row => row.token));
        const remaining = tokens.filter(row => !done.has(row.token));
        let failures = 0;
        for (let offset = 0; offset < remaining.length; offset += 100) {
          const batch = remaining.slice(offset, offset + 100);
          const response = await fetch('https://exp.host/--/api/v2/push/send', {
            method: 'POST', headers: { 'Content-Type': 'application/json', ...(Deno.env.get('EXPO_ACCESS_TOKEN') ? { Authorization: `Bearer ${Deno.env.get('EXPO_ACCESS_TOKEN')}` } : {}) },
            body: JSON.stringify(batch.map(row => ({ to: row.token, title: job.title, body: job.message, sound: 'default', channelId: 'announcements', priority: 'high', data: { announcementId: job.announcement_id } }))),
          });
          const result = await response.json();
          if (!response.ok || !Array.isArray(result.data) || result.data.length !== batch.length) throw new Error('Push provider rejected request');
          for (let i = 0; i < batch.length; i++) {
            const ticket = result.data[i];
            if (ticket.status === 'ok') {
              const { error } = await service.from('announcement_push_deliveries').upsert({ job_id: job.id, token: batch[i].token, status: 'accepted', ticket_id: ticket.id });
              if (error) throw error;
              accepted++;
            } else if (ticket.details?.error === 'DeviceNotRegistered') {
              await service.from('device_push_tokens').delete().eq('token', batch[i].token);
            } else failures++;
          }
        }
        await service.from('announcement_push_jobs').update({ status: failures ? 'failed' : 'accepted', last_error: failures ? 'Some device notifications were rejected; check Expo/FCM credentials' : null }).eq('id', job.id);
      } catch {
        await service.from('announcement_push_jobs').update({ status: 'failed', last_error: 'Push dispatch failed; check function logs and provider configuration' }).eq('id', job.id);
      }
    }
    return new Response(JSON.stringify({ accepted }), { headers });
  } catch {
    return new Response(JSON.stringify({ error: 'Notification dispatch unavailable' }), { status: 503, headers });
  }
});
