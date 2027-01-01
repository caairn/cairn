const v = (name) => `var(--${name})`;
module.exports = {
  content: [__dirname + "/src/**/*.{jsx,js,html}"],
  theme: {
    extend: {
      colors: {
        bg: v("bg"), card: v("card"), line: v("border"), ink: v("ink"), muted: v("muted"),
        accent: v("accent"), soft: v("accent-soft"), onaccent: v("on-accent"), link: v("link"), hi: v("hi"), danger: v("danger"), warn: v("warn"), track: v("track"),
      },
      fontFamily: { sans: ['"Hanken Grotesk"', "system-ui", "sans-serif"] },
      fontSize: { xs: ["15px", "21px"], sm: ["17px", "25px"] },
    },
  },
};
