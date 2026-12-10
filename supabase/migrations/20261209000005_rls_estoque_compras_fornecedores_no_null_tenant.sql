-- Migration corretiva: Remove a possibilidade de INSERT com clinica_id IS NULL
-- nas tabelas estoque, compras e fornecedores, preservando a matriz de permissões
-- aprovada e o isolamento estrito por tenant.

ALTER POLICY "Tenant Insert estoque" ON public.estoque
WITH CHECK (
    clinica_id = public.get_my_clinica_id()
    AND public.get_my_role() IN ('admin', 'admin_clinica', 'dentista', 'recepcao', 'super_admin')
);

ALTER POLICY "Tenant Insert compras" ON public.compras
WITH CHECK (
    clinica_id = public.get_my_clinica_id()
    AND public.get_my_role() IN ('admin', 'admin_clinica', 'financeiro', 'super_admin')
);

ALTER POLICY "Tenant Insert fornecedores" ON public.fornecedores
WITH CHECK (
    clinica_id = public.get_my_clinica_id()
    AND public.get_my_role() IN ('admin', 'admin_clinica', 'financeiro', 'super_admin')
);
