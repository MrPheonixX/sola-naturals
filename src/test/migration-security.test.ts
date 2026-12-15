import { describe, expect, it } from 'vitest';
import migration005 from '../../supabase/migrations/0005_security_hardening.sql?raw';

describe('0005_security_hardening.sql privilege & RLS invariants', () => {
  it('revokes all table-level privileges on public.orders and private tables from PUBLIC and anon', () => {
    expect(migration005).toMatch(
      /REVOKE ALL ON TABLE public\.orders FROM PUBLIC, anon, authenticated;/,
    );
    expect(migration005).toMatch(
      /GRANT SELECT ON TABLE public\.orders TO authenticated;/,
    );
    expect(migration005).toMatch(
      /GRANT UPDATE \(status, payment_status, payment_reference, admin_notes\) ON TABLE public\.orders TO authenticated;/,
    );
    expect(migration005).toMatch(/GRANT ALL ON TABLE public\.orders TO service_role;/);

    const privateTables = [
      'admins',
      'store_private_settings',
      'payment_method_configurations',
      'payment_configuration_audit',
      'admin_notification_targets',
      'admin_link_codes',
      'notification_queue',
      'contact_messages',
      'customer_profiles',
      'customer_addresses',
      'rate_limit_buckets',
    ];
    for (const tbl of privateTables) {
      expect(migration005).toContain(`REVOKE ALL ON TABLE public.${tbl} FROM PUBLIC, anon`);
    }
  });

  it('protects all financial, customer snapshot, and shipping fields via SECURITY INVOKER BEFORE UPDATE trigger', () => {
    expect(migration005).toContain('CREATE OR REPLACE FUNCTION public.protect_order_immutable_fields()');
    expect(migration005).toContain('SECURITY INVOKER');
    expect(migration005).toContain("IF current_user IN ('service_role', 'postgres', 'supabase_admin') THEN");

    const immutableColumns = [
      'subtotal',
      'shipping_fee',
      'total',
      'currency',
      'customer_id',
      'customer_name',
      'customer_email',
      'customer_phone',
      'emirate',
      'city',
      'area',
      'street',
      'building',
      'unit_number',
      'delivery_instructions',
      'payment_method',
      'transfer_proof_path',
      'order_number',
      'idempotency_key',
    ];
    for (const col of immutableColumns) {
      expect(migration005).toContain(`OLD.${col} IS DISTINCT FROM NEW.${col}`);
    }
  });

  it('enforces MFA AAL2 inside database helper functions is_admin, is_owner, and current_admin_role', () => {
    expect(migration005).toContain('CREATE OR REPLACE FUNCTION public.has_required_aal()');
    expect(migration005).toContain("COALESCE(auth.jwt()->>'aal', 'aal1') = 'aal2'");
    expect(migration005).toMatch(/CREATE OR REPLACE FUNCTION public\.is_admin\(\)[\s\S]*?public\.has_required_aal\(\)/);
    expect(migration005).toMatch(/CREATE OR REPLACE FUNCTION public\.is_owner\(\)[\s\S]*?public\.has_required_aal\(\)/);
    expect(migration005).toMatch(/CREATE OR REPLACE FUNCTION public\.current_admin_role\(\)[\s\S]*?public\.has_required_aal\(\)/);
  });

  it('restricts payment_method_configurations direct table read to OWNER and pins updated_by to auth.uid()', () => {
    expect(migration005).toContain(
      'DROP POLICY IF EXISTS "Admins read payment method status" ON public.payment_method_configurations;',
    );
    expect(migration005).toContain(
      'CREATE OR REPLACE FUNCTION public.get_payment_methods_status_for_admin()',
    );
    expect(migration005).toContain('NEW.updated_by := auth.uid();');
  });

  it('hides exact sales counts from public get_best_selling_products RPC', () => {
    expect(migration005).toContain('DROP FUNCTION IF EXISTS public.get_best_selling_products(INTEGER);');
    expect(migration005).toMatch(
      /CREATE OR REPLACE FUNCTION public\.get_best_selling_products\(limit_count INTEGER DEFAULT 8\)\s+RETURNS TABLE \(\s+product_id UUID\s+\)/,
    );
    expect(migration005).not.toContain('AS units_sold');
  });

  it('aggregates duplicate product_id entries in create_order_atomic before locking and decrementing stock', () => {
    expect(migration005).toContain('SUM((elem->>\'quantity\')::INTEGER)::INTEGER AS quantity');
    expect(migration005).toContain('GROUP BY (elem->>\'product_id\')::UUID');
    expect(migration005).toContain("RAISE EXCEPTION 'INVALID_QUANTITY';");
  });
});
