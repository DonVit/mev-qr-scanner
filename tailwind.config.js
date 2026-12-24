module.exports = {
  content: ["./app/**/*.tsx", "./components/**/*.tsx"],
  presets: [require("nativewind/preset")],
  theme: {
    extend: {
      colors: {
        ink: "#172621",
        paper: "#F3F5F1",
        pine: "#135243",
        mint: "#C7F17B",
      },
    },
  },
};
