/** Free stock photos from Unsplash, used until the shop has its own. Cropped and resized by Unsplash's own image server. */
export const photo = (id: string, w: number, h: number, extra = "") => `https://images.unsplash.com/photo-${id}?w=${w}&h=${h}&fit=crop&q=75&auto=format${extra}`;
