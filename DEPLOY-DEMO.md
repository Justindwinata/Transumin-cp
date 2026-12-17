# Demo gratis

## Frontend Vercel

Import repository `Justindwinata/Transumin-cp`, branch `main`, dan set Root Directory ke `apps/web`.
Gunakan framework preset Next.js. Tambahkan `NEXT_PUBLIC_API_BASE_URL` dengan URL service API Render.

## API Render

Import repository yang sama dan gunakan `render.yaml` Blueprint. Render akan memasang dependency dengan pnpm, membangun API NestJS, lalu menjalankannya pada port yang diberikan platform.

Demo gratis memiliki cold start dan tidak menjamin database persisten. Untuk alur demo tanpa database eksternal, gunakan fixture demo yang memang ditandai sebagai simulasi. Jangan memasukkan `.env`, token, atau API key ke repository.
