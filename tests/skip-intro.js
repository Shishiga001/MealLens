// Existing diary flows start with the first-run wizard already dismissed.
export const skipIntro = (page) =>
  page.addInitScript(() => localStorage.setItem('nutriq.intro', '1'))
