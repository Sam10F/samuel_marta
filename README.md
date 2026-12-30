# samuel_marta

Invitación de boda en castellano, pensada para el móvil. Los nombres, la fecha, el lugar, los textos y las fotos salen de la página de Notion de la pareja. No van escritos en el código.

## Arranque

```bash
export NOTION_TOKEN=secret_de_la_integracion
export NOTION_PAGE_ID=4439cbf42ddf81c2a2e4cf5cb87e270b
pnpm install
pnpm dev
```

La página queda en http://127.0.0.1:3000 y vuelve a leer Notion cada 15 segundos.

## Comprobación

```bash
pnpm test
pnpm build
pnpm test:e2e
pnpm lint
pnpm format
```
