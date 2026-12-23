/** O navegador de dentro de um aplicativo, onde os anúncios abrem. O Google recusa entrar com a conta por ali. */
export const dentroDeAplicativo = (ua = navigator.userAgent) =>
  /FBAN|FBAV|FB_IAB|Instagram|musical_ly|BytedanceWebview|TikTok|LinkedInApp|Twitter for|\bLine\/|; wv\)/i.test(ua);
