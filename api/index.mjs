// Função serverless da Vercel: expõe o app Express (já compilado em apps/api/dist) em /api/*.
import { createApp } from "../apps/api/dist/main/app.js";

export default createApp();
