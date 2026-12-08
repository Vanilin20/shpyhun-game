// Фронтенд на Cloudflare: сторінки віддаються з public/, а за розкладом
// воркер смикає бекенд на Render, щоб той не засинав (безкоштовний Render спить після 15 хв тиші).
const BACKEND = 'https://shpyhun-game.onrender.com/exists';

export default {
  fetch(request, env) {
    return env.ASSETS.fetch(request);
  },
  scheduled(event, env, ctx) {
    ctx.waitUntil(fetch(BACKEND, { cf: { cacheTtl: 0 } }).catch(() => {}));
  },
};
