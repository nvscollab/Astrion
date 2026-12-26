/* Keyboard, mouse, gamepad and touch, merged into one input object for the simulation. */
(function (root) {
  "use strict";
  const settings = root.ASTRION_SAVE.data.settings;

  function create(handlers) {
    const keys = new Set();
    const touch = { left: false, right: false, thrust: false, fire: false, stick: null };
    const mouse = { fire: false };
    let padPrev = [], padAxisAt = 0;

    function reset() {
      keys.clear();
      Object.assign(touch, { left: false, right: false, thrust: false, fire: false, stick: null });
      mouse.fire = false;
      document.querySelectorAll("#touch .on").forEach((b) => b.classList.remove("on"));
    }

    const GAME_KEYS = ["ArrowLeft", "ArrowRight", "ArrowUp", "ArrowDown", "Space"];
    window.addEventListener("keydown", (e) => {
      if (handlers.playing()) {
        if (GAME_KEYS.includes(e.code)) e.preventDefault();
        keys.add(e.code);
        if (!e.repeat && (e.code === "ShiftLeft" || e.code === "ShiftRight")) handlers.hyperspace();
        if (!e.repeat && e.code === "KeyC") handlers.view();
      }
      if (!e.repeat && (e.code === "Escape" || e.code === "KeyP")) handlers.back();
      if (!e.repeat && e.code === "KeyF") handlers.fullscreen();
    });
    window.addEventListener("keyup", (e) => keys.delete(e.code));
    window.addEventListener("blur", reset);

    // Mouse: left button shoots. Pointer movement and other buttons are deliberately ignored.
    const scene = document.getElementById("scene");
    scene.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button === 0 && settings.mouse && handlers.playing()) mouse.fire = true;
    });
    window.addEventListener("pointerup", (e) => {
      if (e.pointerType === "mouse" && e.button === 0) mouse.fire = false;
    });
    scene.addEventListener("contextmenu", (e) => e.preventDefault());

    // Touch buttons (pointer events give real multi-touch)
    document.querySelectorAll("[data-hold]").forEach((btn) => {
      const key = btn.dataset.hold;
      const set = (on) => (e) => {
        e.preventDefault();
        btn.classList.toggle("on", on);
        if (key === "hyper") { if (on) handlers.hyperspace(); }
        else touch[key] = on;
      };
      btn.addEventListener("pointerdown", set(true));
      ["pointerup", "pointercancel", "lostpointercapture"].forEach((n) => btn.addEventListener(n, set(false)));
      btn.addEventListener("contextmenu", (e) => e.preventDefault());
    });
    const stick = document.querySelector(".stick"), knob = stick.querySelector("i");
    let stickId = null;
    const moveStick = (e) => {
      if (e.pointerId !== stickId) return;
      const r = stick.getBoundingClientRect(), half = r.width / 2;
      let x = (e.clientX - r.left - half) / half, y = (e.clientY - r.top - half) / half;
      const len = Math.hypot(x, y);
      if (len > 1) { x /= len; y /= len; }
      touch.stick = { x, y };
      knob.style.transform = "translate(" + x * 60 + "%," + y * 60 + "%)";
    };
    const endStick = (e) => {
      if (e.pointerId !== stickId) return;
      stickId = null; touch.stick = null; knob.style.transform = "";
    };
    stick.addEventListener("pointerdown", (e) => { stickId = e.pointerId; stick.setPointerCapture(e.pointerId); moveStick(e); });
    stick.addEventListener("pointermove", moveStick);
    stick.addEventListener("pointerup", endStick);
    stick.addEventListener("pointercancel", endStick);

    window.addEventListener("gamepadconnected", (e) => handlers.toast("Gamepad connected: " + e.gamepad.id.slice(0, 40)));
    window.addEventListener("gamepaddisconnected", () => { handlers.toast("Gamepad disconnected"); handlers.padLost(); });

    /** Call once per frame. */
    function read(shipAngle) {
      const has = (...c) => c.some((k) => keys.has(k));
      let turn = (has("KeyD", "ArrowRight") || touch.right ? 1 : 0) - (has("KeyA", "ArrowLeft") || touch.left ? 1 : 0);
      let thrust = has("KeyW", "ArrowUp") || touch.thrust;
      let fire = has("Space") || touch.fire || mouse.fire;
      let heading = null;

      const pad = navigator.getGamepads ? Array.from(navigator.getGamepads()).find((p) => p && p.connected) : null;
      if (pad) {
        const b = pad.buttons.map((x) => x.pressed), ax = pad.axes[0] || 0, ay = pad.axes[1] || 0;
        const press = (i) => b[i] && !padPrev[i];
        if (handlers.playing()) {
          if (Math.abs(ax) > 0.2) turn = ax;
          if (b[14]) turn = -1;
          if (b[15]) turn = 1;
          thrust = thrust || b[7] || b[12] || ay < -0.6;
          fire = fire || b[0] || b[5];
          if (press(2)) handlers.hyperspace();
          if (press(3)) handlers.view();
          if (press(9)) handlers.back();
        } else {
          const now = performance.now();
          const stickDir = now > padAxisAt ? (ay > 0.6 || ax > 0.6 ? 1 : ay < -0.6 || ax < -0.6 ? -1 : 0) : 0;
          if (stickDir) padAxisAt = now + 220;
          if (press(13) || press(15) || stickDir === 1) handlers.focus(1);
          if (press(12) || press(14) || stickDir === -1) handlers.focus(-1);
          if (press(0)) handlers.activate();
          if (press(1) || press(9)) handlers.back();
        }
        padPrev = b;
      }

      // Touch stick: push in the screen direction you want to face; push far to thrust.
      if (touch.stick) {
        const { x, y } = touch.stick, len = Math.hypot(x, y);
        if (len > 0.25) {
          if (settings.camera === 4) heading = Math.atan2(y, x);
          else turn = Math.max(-1, Math.min(1, x * 1.4));
          if (settings.camera === 4 ? len > 0.8 : y < -0.6) thrust = true;
        }
      }
      if (settings.autoFire && document.body.classList.contains("touching")) fire = true;
      return { turn, thrust, fire, heading };
    }
    return { read, reset };
  }
  root.ASTRION_INPUT = { create };
})(window);
