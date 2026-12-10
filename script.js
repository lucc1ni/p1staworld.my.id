// Jam lokal: mengikuti waktu perangkat, tanpa permintaan jaringan.
const clock = document.querySelector('#clock');

function updateClock() {
  if (!clock) return;
  clock.textContent = new Intl.DateTimeFormat('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date());
}

updateClock();
window.setInterval(updateClock, 60_000);
