/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./*.html",
    "./student/*.html",
    "./teacher/*.html",
    "./admin/*.html",
    "./js/**/*.js",
    "./student/js/**/*.js",
    "./teacher/js/**/*.js",
    "./admin/js/**/*.js"
  ],
  theme: {
    extend: {
      colors: {
        primary: '#4F46E5', /* Indigo 600 */
        success: '#10B981', /* Emerald 500 */
        danger: '#F43F5E',  /* Rose 500 */
        warning: '#F59E0B', /* Amber 500 */
      },
      fontFamily: {
        inter: ['Inter', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
