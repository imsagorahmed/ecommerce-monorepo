/** Without API_URL the API runs next to the website, as a Netlify function. */
export const apiUrl = () => process.env.API_URL || `${process.env.SITE_URL?.replace(/\/$/, "")}/.netlify/functions/shop-api`;
