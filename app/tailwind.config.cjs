const v = (name) => `var(--${name})`;
module.exports = {
  content: [__dirname + "/src/**/*.{jsx,js,html}"],
  safelist: ["btn-primary", "btn-soft"],   // kit.jsx puts these names together, so the scan can't see them
  theme: {
    extend: {
      colors: {
        bg: v("bg"), surface: v("surface"), card: v("card"), line: v("border"), ink: v("ink"), muted: v("muted"),
        accent: v("accent"), soft: v("accent-soft"), onaccent: v("on-accent"), danger: v("danger"), warn: v("warn"), track: v("track"),
      },
      fontFamily: { sans: ['"Hanken Grotesk"', "system-ui", "sans-serif"] },
      fontSize: { "2xs": ["11.5px", "16px"], xs: ["12.5px", "18px"], sm: ["14px", "21px"] },
    },
  },
};
