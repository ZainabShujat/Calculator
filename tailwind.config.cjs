/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./index.html", "./src/**/*.{ts,tsx,js,jsx}"],
  theme: {
    extend: {
      colors: {
        accent: "#FF4066",
        surface: "#FFF0F5",
      },
      borderRadius: {
        xl: "1rem",
      },
    },
  },
  plugins: [],
};
