/* Visual effects: anatomical 3D heart (ray-marched), scroll reveal, card tilt, particles. */
(function () {
  // ---------- scroll reveal ----------
  const reveals = document.querySelectorAll(".reveal");
  if ("IntersectionObserver" in window) {
    const io = new IntersectionObserver(
      (entries) => {
        entries.forEach((e) => {
          if (e.isIntersecting) {
            e.target.classList.add("in");
            io.unobserve(e.target);
          }
        });
      },
      { threshold: 0.15, rootMargin: "0px 0px -40px 0px" }
    );
    reveals.forEach((el) => io.observe(el));
  } else {
    reveals.forEach((el) => el.classList.add("in"));
  }

  // ---------- card tilt + pointer sheen ----------
  if (window.matchMedia("(pointer: fine)").matches) {
    document.querySelectorAll(".tilt").forEach((card) => {
      card.addEventListener("pointermove", (e) => {
        const r = card.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width;
        const py = (e.clientY - r.top) / r.height;
        card.style.setProperty("--ry", ((px - 0.5) * 8).toFixed(2) + "deg");
        card.style.setProperty("--rx", ((0.5 - py) * 8).toFixed(2) + "deg");
        card.style.setProperty("--mx", px * 100 + "%");
        card.style.setProperty("--my", py * 100 + "%");
      });
      card.addEventListener("pointerleave", () => {
        card.style.setProperty("--rx", "0deg");
        card.style.setProperty("--ry", "0deg");
      });
    });
  }

  // ---------- sparse floating particles (off for reduced motion) ----------
  if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    const field = document.createElement("div");
    field.className = "particles";
    for (let i = 0; i < 18; i++) {
      const p = document.createElement("span");
      const size = 2 + Math.random() * 3;
      p.style.left = Math.random() * 100 + "%";
      p.style.width = p.style.height = size + "px";
      p.style.animationDuration = 14 + Math.random() * 16 + "s";
      p.style.animationDelay = -Math.random() * 20 + "s";
      field.appendChild(p);
    }
    document.body.appendChild(field);
  }

})();
