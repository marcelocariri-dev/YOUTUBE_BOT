import { env } from "./config/env.js";
import { createApp } from "./app.js";

createApp().listen(env.port, () => {
  console.log(`baixa.fm API rodando em http://localhost:${env.port}/api`);
});
