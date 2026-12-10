-- Migration: Restringe políticas de escrita (INSERT, UPDATE, DELETE) por papel (role)
-- nas tabelas estoque, compras, fornecedores e notas_fiscais, preservando o
-- isolamento multi-tenant por clinica_id = public.get_my_clinica_id().

-- 1. ESTOQUE: admin, admin_clinica, dentista, recepcao, super_admin
ALTER POLICY "Tenant Insert estoque" ON public.estoque
WITH CHECK (
    (clinica_id = public.get_my_clinica_id() OR clinica_id IS NULL)
    AND public.get_my_role() IN ('admin', 'admin_clinica', 'dentista', 'recepcao', 'super_admin')
);

ALTER POLICY "Tenant Update estoque" ON public.estoque
USING (
    clinica_id = public.get_my_clinica_id()
    AND public.get_my_role() IN ('admin', 'admin_clinica', 'dentista', 'recepcao', 'super_admin')
)
WITH CHECK (
    clinica_id = public.get_my_clinica_id()
    AND public.get_my_role() IN ('admin', 'admin_clinica', 'dentista', 'recepcao', 'super_admin')
);

ALTER POLICY "Tenant Delete estoque" ON public.estoque
USING (
    clinica_id = public.get_my_clinica_id()
    AND public.get_my_role() IN ('admin', 'admin_clinica', 'dentista', 'recepcao', 'super_admin')
);

-- 2. COMPRAS: admin, admin_clinica, financeiro, super_admin
ALTER POLICY "Tenant Insert compras" ON public.compras
WITH CHECK (
    (clinica_id = public.get_my_clinica_id() OR clinica_id IS NULL)
    AND public.get_my_role() IN ('admin', 'admin_clinica', 'financeiro', 'super_admin')
);

ALTER POLICY "Tenant Update compras" ON public.compras
USING (
    clinica_id = public.get_my_clinica_id()
    AND public.get_my_role() IN ('admin', 'admin_clinica', 'financeiro', 'super_admin')
)
WITH CHECK (
    clinica_id = public.get_my_clinica_id()
    AND public.get_my_role() IN ('admin', 'admin_clinica', 'financeiro', 'super_admin')
);

ALTER POLICY "Tenant Delete compras" ON public.compras
USING (
    clinica_id = public.get_my_clinica_id()
    AND public.get_my_role() IN ('admin', 'admin_clinica', 'financeiro', 'super_admin')
);

-- 3. FORNECEDORES: admin, admin_clinica, financeiro, super_admin
ALTER POLICY "Tenant Insert fornecedores" ON public.fornecedores
WITH CHECK (
    (clinica_id = public.get_my_clinica_id() OR clinica_id IS NULL)
    AND public.get_my_role() IN ('admin', 'admin_clinica', 'financeiro', 'super_admin')
);

ALTER POLICY "Tenant Update fornecedores" ON public.fornecedores
USING (
    clinica_id = public.get_my_clinica_id()
    AND public.get_my_role() IN ('admin', 'admin_clinica', 'financeiro', 'super_admin')
)
WITH CHECK (
    clinica_id = public.get_my_clinica_id()
    AND public.get_my_role() IN ('admin', 'admin_clinica', 'financeiro', 'super_admin')
);

ALTER POLICY "Tenant Delete fornecedores" ON public.fornecedores
USING (
    clinica_id = public.get_my_clinica_id()
    AND public.get_my_role() IN ('admin', 'admin_clinica', 'financeiro', 'super_admin')
);

-- 4. NOTAS FISCAIS: admin, admin_clinica, financeiro, super_admin
-- (Tenant Insert notas_fiscais já restringido em 20261109000004_papeis_e_policies.sql)
ALTER POLICY "Tenant Select notas_fiscais" ON public.notas_fiscais
USING (
    clinica_id = public.get_my_clinica_id()
    AND public.get_my_role() IN ('admin', 'admin_clinica', 'financeiro', 'super_admin')
);

ALTER POLICY "Tenant Update notas_fiscais" ON public.notas_fiscais
USING (
    clinica_id = public.get_my_clinica_id()
    AND public.get_my_role() IN ('admin', 'admin_clinica', 'financeiro', 'super_admin')
)
WITH CHECK (
    clinica_id = public.get_my_clinica_id()
    AND public.get_my_role() IN ('admin', 'admin_clinica', 'financeiro', 'super_admin')
);

ALTER POLICY "Tenant Delete notas_fiscais" ON public.notas_fiscais
USING (
    clinica_id = public.get_my_clinica_id()
    AND public.get_my_role() IN ('admin', 'admin_clinica', 'financeiro', 'super_admin')
);
