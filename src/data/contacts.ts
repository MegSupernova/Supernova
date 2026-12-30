import { to } from "../scripts/paths";

/** Contatti mostrati nel mondo dipinto (pannello di `World`). Si modificano qui. */
export const email = "gregoriferrimargherita@gmail.com";

export const socials = [
  {
    label: "LinkedIn",
    href: "https://www.linkedin.com/in/margherita-gregori-ferri-55382752/",
  },
  { label: "Instagram", href: "https://www.instagram.com/meg_supernova" },
  { label: "CodePen", href: "https://codepen.io/MegSupernova/" },
];

/** In fondo ai contatti */
export const policies = [
  { label: "Privacy Policy", href: to("/privacy-policy/") },
  { label: "Cookie Policy", href: to("/cookie-policy/") },
];
