/** Téléphone ou tablette : pas de souris, donc ni survol, ni double-clic, ni clic droit. */
export const isTouch = () => window.matchMedia('(hover: none)').matches;
