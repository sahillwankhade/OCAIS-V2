-- Expose only the scoped operational break state in the anonymous leased projection.
CREATE OR REPLACE FUNCTION public.read_station_display(p_device_id uuid, p_credential text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE station ocais_private.station_leases; result jsonb; local_date date; assignment uuid; break_state text; now_at timestamptz := clock_timestamp();
BEGIN
    station := ocais_private.authorize_station(p_device_id, p_credential, 'DISPLAY');
    IF station.device_id IS NULL THEN RETURN NULL; END IF;
    SELECT (clock_timestamp() AT TIME ZONE h.timezone)::date INTO local_date FROM public.hospitals h WHERE h.id = station.hospital_id;
    assignment := (select p.assignment_id from ocais_private.phase7d_doctors() p where p.id=station.doctor_id);
    SELECT CASE
      WHEN EXISTS (
        SELECT 1 FROM ocais_private.staff_restrictions r WHERE r.hospital_id=station.hospital_id
          AND (r.assignment_id IS NULL OR r.assignment_id=assignment) AND r.kind='break'
          AND r.active AND NOT r.deferred AND r.starts_at<=now_at
          AND (r.ends_at IS NULL OR now_at<r.ends_at)
      ) THEN 'active'
      WHEN EXISTS (
        SELECT 1 FROM ocais_private.staff_restrictions r WHERE r.hospital_id=station.hospital_id
          AND (r.assignment_id IS NULL OR r.assignment_id=assignment) AND r.kind='break'
          AND r.active AND r.deferred
      ) THEN 'after_consultation'
      ELSE 'none'
    END INTO break_state;
    SELECT jsonb_build_object(
        'doctorName', d.full_name, 'cabin', d.cabin_number, 'delayMinutes', greatest(0, d.delay_minutes),
        'breakState', break_state,
        'calledToken', CASE WHEN break_state='none' AND NOT EXISTS(
          SELECT FROM ocais_private.queue_disruptions x WHERE x.hospital_id=station.hospital_id AND x.ended_at IS NULL
        ) THEN (
          SELECT q.token FROM ocais_private.consultation_queue_rows(station.hospital_id,d.id,assignment,local_date,now_at) q
          WHERE q.state='called' ORDER BY q.token LIMIT 1
        ) END,
        'missedToken', (
          SELECT q.token FROM ocais_private.consultation_queue_rows(station.hospital_id,d.id,assignment,local_date,now_at) q
          JOIN LATERAL (SELECT e.kind,e.id FROM ocais_private.report_queue_events e
            WHERE e.appointment_id=q.id ORDER BY e.id DESC LIMIT 1) latest ON true
          WHERE latest.kind='missed' AND q.state='missed' ORDER BY latest.id DESC LIMIT 1
        ),
        'recalledToken', (
          SELECT q.token FROM ocais_private.consultation_queue_rows(station.hospital_id,d.id,assignment,local_date,now_at) q
          JOIN LATERAL (SELECT e.kind,e.id FROM ocais_private.report_queue_events e
            WHERE e.appointment_id=q.id ORDER BY e.id DESC LIMIT 1) latest ON true
          WHERE latest.kind='recall' AND q.state IN ('waiting','called') ORDER BY latest.id DESC LIMIT 1
        ),
        'currentToken', (SELECT a.token_number FROM public.appointments a
            WHERE a.hospital_id = station.hospital_id AND a.doctor_id = d.id AND (a.slot_date = local_date or exists(select from ocais_private.consultations c
                where c.appointment_id=a.id and c.finished_at is null))
              AND a.deleted_at IS NULL AND a.state = 'IN_CONSULT'
            ORDER BY a.consultation_start_time DESC NULLS LAST, a.token_number LIMIT 1),
        'upcomingTokens', (SELECT coalesce(jsonb_agg(q.token ORDER BY q.queue_position), '[]'::jsonb)
            FROM (SELECT k.token,k.queue_position FROM ocais_private.queue_order(station.hospital_id,d.id,
              assignment,local_date,now_at) k
              ORDER BY k.queue_position LIMIT 10) q))
    INTO result FROM public.doctors d WHERE d.id = station.doctor_id;
    IF station.expires_at <= clock_timestamp() THEN RETURN NULL; END IF;
    RETURN result;
END;
$$;
