// Backsound website. Atur di sini: file musik, volume, dan teks tombol.
const BGM_CONFIG = {
  src: "backsound.mp3",
  volume: 0.8,
  playLabel: "Putar Musik",
  pauseLabel: "Jeda Musik",
};

const bgm = document.querySelector("#bgm");
const musicButton = document.querySelector("#music-toggle");

if (bgm && musicButton) {
  bgm.src = BGM_CONFIG.src;
  bgm.volume = BGM_CONFIG.volume;
  musicButton.textContent = BGM_CONFIG.playLabel;

  musicButton.addEventListener("click", async () => {
    if (bgm.paused) {
      try {
        await bgm.play();
        musicButton.textContent = BGM_CONFIG.pauseLabel;
        musicButton.classList.add("is-playing");
      } catch (err) {
        console.error("Musik gagal diputar:", err);
      }
    } else {
      bgm.pause();
      musicButton.textContent = BGM_CONFIG.playLabel;
      musicButton.classList.remove("is-playing");
    }
  });
}
