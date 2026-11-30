-- One-time copy of the legacy single-table data (public.records, one JSON row per
-- thing) into the normalized tms tables. Runs as a single DO block, so it is atomic:
-- everything is copied or nothing is. Skipped on databases without the legacy table.
-- The legacy tables are left untouched (rollback = deploy the previous app version).

CREATE OR REPLACE FUNCTION tms._try_date(v text) RETURNS date LANGUAGE plpgsql IMMUTABLE AS $$
BEGIN
  IF v IS NULL OR btrim(v) = '' THEN RETURN NULL; END IF;
  RETURN v::date;
EXCEPTION WHEN others THEN RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION tms._try_num(v text) RETURNS numeric LANGUAGE plpgsql IMMUTABLE AS $$
BEGIN
  IF v IS NULL OR btrim(v) = '' THEN RETURN NULL; END IF;
  RETURN v::numeric;
EXCEPTION WHEN others THEN RETURN NULL;
END $$;

CREATE OR REPLACE FUNCTION tms._norm(v text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
  SELECT lower(btrim(coalesce(v, '')))
$$;

DO $migrate$
DECLARE
  has_legacy boolean := to_regclass('public.records') IS NOT NULL;
BEGIN
  IF NOT has_legacy THEN
    RAISE NOTICE 'No legacy public.records table — nothing to copy.';
    RETURN;
  END IF;

  -- 1. Organizations: one per legacy owner. Reuse the owner's user id as the org id.
  INSERT INTO tms.organizations (id, name)
  SELECT o.owner_id,
         coalesce(nullif(btrim(s.data #>> '{company,name}'), ''), 'My business')
  FROM (
    SELECT owner_id FROM public.records
    UNION
    SELECT owner_id FROM public.org_members
  ) o
  LEFT JOIN public.records s ON s.owner_id = o.owner_id AND s.kind = 'settings' AND s.row_id = 'default'
  ON CONFLICT (id) DO NOTHING;

  -- 2. Settings
  INSERT INTO tms.settings (
    organization_id, company_name, company_owner, company_address, company_phone, company_email,
    company_mc, company_dot, company_ein, currency, tax_label, tax_rate, default_terms,
    fuel_surcharge_per_mile, invoice_prefix, invoice_next, receipt_prefix, receipt_next, pad,
    number_reset, sequence_period, onboarded, updated_at)
  SELECT r.owner_id,
         coalesce(r.data #>> '{company,name}', ''),
         coalesce(r.data #>> '{company,owner}', ''),
         coalesce(r.data #>> '{company,address}', ''),
         coalesce(r.data #>> '{company,phone}', ''),
         coalesce(r.data #>> '{company,email}', ''),
         coalesce(r.data #>> '{company,mc}', ''),
         coalesce(r.data #>> '{company,dot}', ''),
         coalesce(r.data #>> '{company,ein}', ''),
         coalesce(nullif(r.data ->> 'currency', ''), 'USD'),
         coalesce(r.data ->> 'taxLabel', 'Sales tax'),
         coalesce(tms._try_num(r.data ->> 'taxRate'), 0),
         coalesce(nullif(r.data ->> 'defaultTerms', ''), 'Net 30'),
         coalesce(tms._try_num(r.data ->> 'fuelSurchargePerMile'), 0),
         coalesce(r.data ->> 'invoicePrefix', 'INV-'),
         coalesce(tms._try_num(r.data ->> 'invoiceNext')::int, 1001),
         coalesce(r.data ->> 'receiptPrefix', 'RCT-'),
         coalesce(tms._try_num(r.data ->> 'receiptNext')::int, 1001),
         coalesce(tms._try_num(r.data ->> 'pad')::int, 4),
         (CASE r.data ->> 'numberReset' WHEN 'yearly' THEN 'yearly' WHEN 'monthly' THEN 'monthly' ELSE 'never' END)::tms.number_reset,
         coalesce(r.data ->> 'sequencePeriod', ''),
         coalesce((r.data ->> 'onboarded')::boolean, false),
         r.updated_at
  FROM public.records r
  WHERE r.kind = 'settings' AND r.row_id = 'default'
  ON CONFLICT (organization_id) DO NOTHING;

  -- 3. Employees (drivers) + their fixed deductions
  INSERT INTO tms.employees (
    organization_id, ref, name, role, cdl, phone, pay_type, pay_rate, hired_on, status,
    driver_type, percent, percent_basis, pay_frequency, updated_at)
  SELECT r.owner_id, r.row_id,
         btrim(coalesce(r.data ->> 'name', r.row_id)),
         coalesce(nullif(r.data ->> 'role', ''), 'Company Driver'),
         coalesce(r.data ->> 'cdl', ''),
         coalesce(r.data ->> 'phone', ''),
         (CASE r.data ->> 'payType' WHEN 'Percentage' THEN 'Percentage' WHEN 'Hourly' THEN 'Hourly' ELSE 'Per mile' END)::tms.pay_type,
         coalesce(tms._try_num(r.data ->> 'payRate'), 0),
         tms._try_date(r.data ->> 'hiredOn'),
         (CASE r.data ->> 'status' WHEN 'On leave' THEN 'On leave' ELSE 'Active' END)::tms.employee_status,
         (CASE r.data ->> 'driverType' WHEN 'Owner operator' THEN 'Owner operator' WHEN 'Company driver' THEN 'Company driver' END)::tms.driver_type,
         tms._try_num(r.data ->> 'percent'),
         (CASE r.data ->> 'percentBasis' WHEN 'gross' THEN 'gross' WHEN 'linehaul' THEN 'linehaul' END)::tms.percent_basis,
         (CASE r.data ->> 'payFrequency' WHEN 'Weekly' THEN 'Weekly' WHEN 'Biweekly' THEN 'Biweekly' END)::tms.pay_frequency,
         r.updated_at
  FROM public.records r
  WHERE r.kind = 'employees';

  INSERT INTO tms.employee_fixed_deductions (employee_id, ref, label, amount, position)
  SELECT e.id,
         coalesce(nullif(d.value ->> 'id', ''), 'D-' || d.ord),
         coalesce(d.value ->> 'label', ''),
         coalesce(tms._try_num(d.value ->> 'amount'), 0),
         d.ord - 1
  FROM public.records r
  JOIN tms.employees e ON e.organization_id = r.owner_id AND e.ref = r.row_id
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(r.data -> 'fixedDeductions') = 'array' THEN r.data -> 'fixedDeductions' ELSE '[]'::jsonb END
  ) WITH ORDINALITY AS d(value, ord)
  WHERE r.kind = 'employees';

  -- 4. Trucks
  INSERT INTO tms.trucks (
    organization_id, ref, unit, year, make, model, vin, plate, odometer, last_service_miles,
    service_interval_miles, status, updated_at)
  SELECT r.owner_id, r.row_id,
         coalesce(nullif(r.data ->> 'unit', ''), r.row_id),
         tms._try_num(r.data ->> 'year')::int,
         coalesce(r.data ->> 'make', ''),
         coalesce(r.data ->> 'model', ''),
         coalesce(r.data ->> 'vin', ''),
         coalesce(r.data ->> 'plate', ''),
         coalesce(round(tms._try_num(r.data ->> 'odometer'))::int, 0),
         coalesce(round(tms._try_num(r.data ->> 'lastServiceMiles'))::int, 0),
         coalesce(round(tms._try_num(r.data ->> 'serviceIntervalMiles'))::int, 25000),
         (CASE r.data ->> 'status' WHEN 'In shop' THEN 'In shop' WHEN 'Out of service' THEN 'Out of service' ELSE 'Active' END)::tms.truck_status,
         r.updated_at
  FROM public.records r
  WHERE r.kind = 'trucks';

  -- 5. Clients: existing client records, plus one per distinct client name typed on loads.
  INSERT INTO tms.clients (
    organization_id, ref, name, contact, phone, email, address, terms, open_balance, updated_at)
  SELECT r.owner_id, r.row_id,
         btrim(coalesce(r.data ->> 'name', r.row_id)),
         coalesce(r.data ->> 'contact', ''),
         coalesce(r.data ->> 'phone', ''),
         coalesce(r.data ->> 'email', ''),
         coalesce(r.data ->> 'address', ''),
         coalesce(r.data ->> 'terms', ''),
         coalesce(tms._try_num(r.data ->> 'openBalance'), 0),
         r.updated_at
  FROM public.records r
  WHERE r.kind = 'clients';

  INSERT INTO tms.clients (organization_id, ref, name)
  SELECT n.owner_id,
         'C-' || (1000 + row_number() OVER (PARTITION BY n.owner_id ORDER BY n.name)),
         n.name
  FROM (
    SELECT DISTINCT ON (r.owner_id, tms._norm(r.data ->> 'client'))
           r.owner_id, btrim(r.data ->> 'client') AS name
    FROM public.records r
    WHERE r.kind = 'loads' AND tms._norm(r.data ->> 'client') <> ''
    ORDER BY r.owner_id, tms._norm(r.data ->> 'client'), r.updated_at
  ) n
  WHERE NOT EXISTS (
    SELECT 1 FROM tms.clients c
    WHERE c.organization_id = n.owner_id AND tms._norm(c.name) = tms._norm(n.name)
  );

  -- 6. Loads. Driver, truck and client become foreign keys
  --    (driver matched by name, truck by its reference, client by name).
  INSERT INTO tms.loads (
    organization_id, ref, load_number, broker_load_number, broker_name, broker_mc,
    client_id, driver_id, truck_id, origin, destination, miles, pickup_date, delivery_date,
    rate, fuel_surcharge, accessorials, accessorial_note, status, commodity, weight_lbs,
    po_number, notes, invoice_status, invoice_date, paid_date, invoice_number, receipt_number,
    settlement_week, updated_at)
  SELECT r.owner_id, r.row_id,
         nullif(btrim(r.data ->> 'loadNumber'), ''),
         nullif(btrim(r.data ->> 'brokerLoadNumber'), ''),
         nullif(btrim(r.data ->> 'brokerName'), ''),
         nullif(btrim(r.data ->> 'brokerMc'), ''),
         (SELECT c.id FROM tms.clients c
           WHERE c.organization_id = r.owner_id AND tms._norm(c.name) = tms._norm(r.data ->> 'client')
           ORDER BY c.created_at LIMIT 1),
         (SELECT e.id FROM tms.employees e
           WHERE e.organization_id = r.owner_id AND tms._norm(e.name) = tms._norm(r.data ->> 'driver')
           ORDER BY e.ref LIMIT 1),
         (SELECT t.id FROM tms.trucks t
           WHERE t.organization_id = r.owner_id AND t.ref = r.data ->> 'truckId'),
         btrim(coalesce(r.data ->> 'origin', '')),
         btrim(coalesce(r.data ->> 'destination', '')),
         coalesce(round(tms._try_num(r.data ->> 'miles'))::int, 0),
         tms._try_date(r.data ->> 'pickup'),
         tms._try_date(r.data ->> 'delivery'),
         coalesce(tms._try_num(r.data ->> 'rate'), 0),
         coalesce(tms._try_num(r.data ->> 'fuelSurcharge'), 0),
         coalesce(tms._try_num(r.data ->> 'accessorials'), 0),
         btrim(coalesce(r.data ->> 'accessorialNote', '')),
         (CASE r.data ->> 'status'
            WHEN 'In transit' THEN 'In transit' WHEN 'Delivered' THEN 'Delivered'
            WHEN 'Invoiced' THEN 'Invoiced' ELSE 'Booked' END)::tms.load_status,
         btrim(coalesce(r.data ->> 'commodity', '')),
         coalesce(round(tms._try_num(r.data ->> 'weightLbs'))::int, 0),
         btrim(coalesce(r.data ->> 'poNumber', '')),
         coalesce(r.data ->> 'notes', ''),
         (CASE r.data ->> 'invoiceStatus' WHEN 'Sent' THEN 'Sent' WHEN 'Paid' THEN 'Paid' ELSE 'Not invoiced' END)::tms.invoice_status,
         tms._try_date(r.data ->> 'invoiceDate'),
         tms._try_date(r.data ->> 'paidDate'),
         nullif(btrim(r.data ->> 'invoiceNumber'), ''),
         nullif(btrim(r.data ->> 'receiptNumber'), ''),
         tms._try_date(r.data ->> 'settlementWeek'),
         r.updated_at
  FROM public.records r
  WHERE r.kind = 'loads';

  INSERT INTO tms.load_stops (load_id, position, location)
  SELECT l.id, s.ord - 1, btrim(s.value)
  FROM public.records r
  JOIN tms.loads l ON l.organization_id = r.owner_id AND l.ref = r.row_id
  CROSS JOIN LATERAL jsonb_array_elements_text(
    CASE WHEN jsonb_typeof(r.data -> 'stops') = 'array' THEN r.data -> 'stops' ELSE '[]'::jsonb END
  ) WITH ORDINALITY AS s(value, ord)
  WHERE r.kind = 'loads' AND btrim(s.value) <> '';

  INSERT INTO tms.load_documents (load_id, kind, name, mime_type, size_bytes, added_on, data_url)
  SELECT l.id, 'rate_con'::tms.document_kind,
         coalesce(r.data #>> '{rateCon,name}', 'rate-confirmation'),
         coalesce(r.data #>> '{rateCon,type}', 'application/octet-stream'),
         coalesce(round(tms._try_num(r.data #>> '{rateCon,size}'))::int, 0),
         coalesce(tms._try_date(r.data #>> '{rateCon,addedOn}'), r.updated_at::date),
         r.data #>> '{rateCon,dataUrl}'
  FROM public.records r
  JOIN tms.loads l ON l.organization_id = r.owner_id AND l.ref = r.row_id
  WHERE r.kind = 'loads' AND jsonb_typeof(r.data -> 'rateCon') = 'object'
    AND coalesce(r.data #>> '{rateCon,dataUrl}', '') <> '';

  -- 7. Settlements: loads become a join table, deductions their own rows.
  INSERT INTO tms.settlements (
    organization_id, ref, employee_id, driver_name, period_start, period_end, weeks, status,
    note, created_on, updated_at)
  SELECT r.owner_id, r.row_id,
         coalesce(
           (SELECT e.id FROM tms.employees e
             WHERE e.organization_id = r.owner_id AND e.ref = r.data ->> 'employeeId'),
           (SELECT e.id FROM tms.employees e
             WHERE e.organization_id = r.owner_id AND tms._norm(e.name) = tms._norm(r.data ->> 'driverName')
             ORDER BY e.ref LIMIT 1)),
         btrim(coalesce(r.data ->> 'driverName', '')),
         coalesce(tms._try_date(r.data ->> 'periodStart'), r.updated_at::date),
         coalesce(tms._try_date(r.data ->> 'periodEnd'), r.updated_at::date),
         coalesce(tms._try_num(r.data ->> 'weeks')::int, 1),
         (CASE r.data ->> 'status' WHEN 'Paid' THEN 'Paid' ELSE 'Open' END)::tms.settlement_status,
         coalesce(r.data ->> 'note', ''),
         coalesce(tms._try_date(r.data ->> 'createdAt'), r.updated_at::date),
         r.updated_at
  FROM public.records r
  WHERE r.kind = 'settlements';

  INSERT INTO tms.settlement_loads (settlement_id, load_id, position)
  SELECT st.id, l.id, min(x.ord) - 1
  FROM public.records r
  JOIN tms.settlements st ON st.organization_id = r.owner_id AND st.ref = r.row_id
  CROSS JOIN LATERAL jsonb_array_elements_text(
    CASE WHEN jsonb_typeof(r.data -> 'loadIds') = 'array' THEN r.data -> 'loadIds' ELSE '[]'::jsonb END
  ) WITH ORDINALITY AS x(value, ord)
  JOIN tms.loads l ON l.organization_id = r.owner_id AND l.ref = x.value
  WHERE r.kind = 'settlements'
  GROUP BY st.id, l.id;

  INSERT INTO tms.settlement_deductions (settlement_id, ref, label, amount, auto, position)
  SELECT st.id,
         coalesce(nullif(d.value ->> 'id', ''), 'D-' || d.ord),
         coalesce(d.value ->> 'label', ''),
         coalesce(tms._try_num(d.value ->> 'amount'), 0),
         coalesce((d.value ->> 'auto')::boolean, false),
         d.ord - 1
  FROM public.records r
  JOIN tms.settlements st ON st.organization_id = r.owner_id AND st.ref = r.row_id
  CROSS JOIN LATERAL jsonb_array_elements(
    CASE WHEN jsonb_typeof(r.data -> 'deductions') = 'array' THEN r.data -> 'deductions' ELSE '[]'::jsonb END
  ) WITH ORDINALITY AS d(value, ord)
  WHERE r.kind = 'settlements';

  -- 8. Expenses
  INSERT INTO tms.expenses (
    organization_id, ref, date, category, truck_id, load_id, driver_id, state, vendor,
    gallons, amount, note, updated_at)
  SELECT r.owner_id, r.row_id,
         coalesce(tms._try_date(r.data ->> 'date'), r.updated_at::date),
         (CASE r.data ->> 'category'
            WHEN 'Fuel' THEN 'Fuel' WHEN 'Tolls' THEN 'Tolls' WHEN 'Repairs' THEN 'Repairs'
            WHEN 'Insurance' THEN 'Insurance' WHEN 'Permits' THEN 'Permits' ELSE 'Other' END)::tms.expense_category,
         (SELECT t.id FROM tms.trucks t WHERE t.organization_id = r.owner_id AND t.ref = r.data ->> 'truckId'),
         (SELECT l.id FROM tms.loads l WHERE l.organization_id = r.owner_id AND l.ref = r.data ->> 'loadId'),
         (SELECT e.id FROM tms.employees e
           WHERE e.organization_id = r.owner_id AND tms._norm(e.name) = tms._norm(r.data ->> 'driver')
           ORDER BY e.ref LIMIT 1),
         upper(btrim(coalesce(r.data ->> 'state', ''))),
         btrim(coalesce(r.data ->> 'vendor', '')),
         coalesce(tms._try_num(r.data ->> 'gallons'), 0),
         coalesce(tms._try_num(r.data ->> 'amount'), 0),
         coalesce(r.data ->> 'note', ''),
         r.updated_at
  FROM public.records r
  WHERE r.kind = 'expenses';

  -- 9. Maintenance (only records whose truck still exists)
  INSERT INTO tms.maintenance_records (
    organization_id, ref, truck_id, date, odometer, type, vendor, cost, note)
  SELECT r.owner_id, r.row_id, t.id,
         coalesce(tms._try_date(r.data ->> 'date'), r.updated_at::date),
         coalesce(round(tms._try_num(r.data ->> 'odometer'))::int, 0),
         coalesce(nullif(r.data ->> 'type', ''), 'Service'),
         btrim(coalesce(r.data ->> 'vendor', '')),
         coalesce(tms._try_num(r.data ->> 'cost'), 0),
         coalesce(r.data ->> 'note', '')
  FROM public.records r
  JOIN tms.trucks t ON t.organization_id = r.owner_id AND t.ref = r.data ->> 'truckId'
  WHERE r.kind = 'maintenance';

  -- 10. IFTA
  INSERT INTO tms.ifta_entries (organization_id, ref, quarter, state, miles, tax_paid_gallons)
  SELECT r.owner_id, r.row_id,
         coalesce(r.data ->> 'quarter', ''),
         upper(btrim(coalesce(r.data ->> 'state', ''))),
         coalesce(round(tms._try_num(r.data ->> 'miles'))::int, 0),
         coalesce(tms._try_num(r.data ->> 'taxPaidGallons'), 0)
  FROM public.records r
  WHERE r.kind = 'ifta';

  -- 11. Members (who can sign in to which business), linked to their driver record.
  IF to_regclass('public.org_members') IS NOT NULL THEN
    INSERT INTO tms.members (user_id, organization_id, role, email, display_name, employee_id, created_at)
    SELECT m.user_id, m.owner_id,
           (CASE WHEN EXISTS (SELECT 1 FROM public.user_roles ur WHERE ur.user_id = m.user_id AND ur.role::text = 'owner')
                 THEN 'owner' ELSE 'driver' END)::tms.member_role,
           p.email,
           nullif(coalesce(nullif(btrim(m.employee_name), ''), btrim(p.full_name)), ''),
           coalesce(
             (SELECT e.id FROM tms.employees e WHERE e.organization_id = m.owner_id AND e.ref = m.employee_id),
             (SELECT e.id FROM tms.employees e
               WHERE e.organization_id = m.owner_id AND m.employee_name IS NOT NULL
                 AND tms._norm(e.name) = tms._norm(m.employee_name)
               ORDER BY e.ref LIMIT 1)),
           m.created_at
    FROM public.org_members m
    LEFT JOIN public.profiles p ON p.id = m.user_id
    ON CONFLICT (user_id) DO NOTHING;
  END IF;
END
$migrate$;

DROP FUNCTION tms._try_date(text);
DROP FUNCTION tms._try_num(text);
DROP FUNCTION tms._norm(text);
