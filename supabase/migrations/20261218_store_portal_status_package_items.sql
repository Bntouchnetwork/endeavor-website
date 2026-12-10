-- Loja: chave separada para o portal e lista do que cada pacote inclui.
-- O SQL completo está no histórico de migrações do Supabase ("registered_agent_catalog_store_sync" e "store_portal_status_package_items"). Resumo:
--   store_products.portal_status (active/coming_soon/hidden): status vale para o site; portal_status vale para o portal do cliente.
--   Gatilhos: ra_catalog_to_store (a caixa Ativo de Registered Agent > Serviços grava as duas chaves) e store_to_ra_catalog.
--   store_package_items (package_code, product_code, mode included|extra): o que cada pacote de abertura liga sozinho no portal
--     e o que o carrinho oferece como extra. Leitura pública (o carrinho do site lê); escrita só admin.
select 1;
