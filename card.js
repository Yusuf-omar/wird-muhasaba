// Weekly summary picture. Shows totals only, never why something was excused.
export async function makeCard({ name, range, score, streak }) {
  await document.fonts.ready;
  const c = document.createElement('canvas');
  c.width = 1080; c.height = 1350;
  const g = c.getContext('2d');
  g.direction = 'rtl';
  g.textAlign = 'center';
  const bg = g.createLinearGradient(0, 0, 0, 1350);
  bg.addColorStop(0, '#0f8f7e'); bg.addColorStop(1, '#055a4f');
  g.fillStyle = bg; g.fillRect(0, 0, 1080, 1350);
  const text = (t, y, size, color = '#fff', x = 540) => {
    g.fillStyle = color; g.font = `700 ${size}px Tajawal, sans-serif`; g.fillText(t, x, y, 960);
  };
  text('وِرْدُ المُحاسَبةِ اليَومي', 150, 74);
  text(name, 250, 52, '#c6ef7a');
  text(range, 320, 36, '#d5f0ea');
  text(`🔥 ${streak}`, 500, 130);
  text('أيام متتالية', 575, 40, '#d5f0ea');
  [['الصلوات', `${score.prayers} / ${score.prayerMax}`], ['الأذكار', `${score.adhkar} / ${score.adhkarMax}`],
   ['صفحات القرآن', `${score.pages}`]].forEach(([label, value], i) => {
    const y = 660 + i * 190;
    g.fillStyle = '#fff';
    g.beginPath(); g.roundRect(90, y, 900, 160, 32); g.fill();
    text(label, y + 100, 46, '#06675a', 770);
    g.direction = 'ltr';
    text(value, y + 105, 64, '#3f8f0a', 300);
    g.direction = 'rtl';
  });
  text('«حاسب نفسك قبل أن تُحاسب»', 1285, 38, '#d5f0ea');
  return new Promise(resolve => c.toBlob(resolve, 'image/png'));
}
