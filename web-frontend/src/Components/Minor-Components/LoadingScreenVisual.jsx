import Logo from "../../assets/Logo.png";

const grains = [
  { angle: 0, light: "#fde68a", mid: "#eab308", dark: "#a16207" },
  { angle: 45, light: "#bef264", mid: "#65a30d", dark: "#3f6212" },
  { angle: 90, light: "#fef08a", mid: "#eab308", dark: "#a16207" },
  { angle: 135, light: "#a3e635", mid: "#4d7c0f", dark: "#365314" },
  { angle: 180, light: "#fde68a", mid: "#d97706", dark: "#92400e" },
  { angle: 225, light: "#bef264", mid: "#65a30d", dark: "#3f6212" },
  { angle: 270, light: "#fef08a", mid: "#eab308", dark: "#a16207" },
  { angle: 315, light: "#a3e635", mid: "#4d7c0f", dark: "#365314" },
];

const backgroundGrains = [
  { left: "9%", top: "17%", angle: "34deg", delay: "0s", light: "#fde68a", dark: "#a16207" },
  { left: "18%", top: "76%", angle: "-28deg", delay: "1.2s", light: "#bef264", dark: "#3f6212" },
  { left: "83%", top: "14%", angle: "-22deg", delay: "2.4s", light: "#fef08a", dark: "#a16207" },
  { left: "91%", top: "68%", angle: "30deg", delay: "0.8s", light: "#a3e635", dark: "#365314" },
  { left: "6%", top: "52%", angle: "-42deg", delay: "1.8s", light: "#fcd34d", dark: "#92400e" },
  { left: "94%", top: "43%", angle: "25deg", delay: "3s", light: "#bef264", dark: "#3f6212" },
  { left: "30%", top: "10%", angle: "-18deg", delay: "2s", light: "#fde68a", dark: "#a16207" },
  { left: "70%", top: "88%", angle: "38deg", delay: "0.4s", light: "#a3e635", dark: "#365314" },
];

export default function LoadingScreenVisual({
  visible = true,
  label = "Loading...",
}) {
  return (
    <div
      className={`global-loading-screen fixed inset-0 z-[999999] flex flex-col items-center justify-center transition-all duration-400 ease-in-out pointer-events-auto select-none ${
        visible
          ? "opacity-100 scale-100"
          : "opacity-0 scale-95 pointer-events-none"
      }`}
    >
      <div aria-hidden="true" className="grainrise-loading-background">
        {backgroundGrains.map((grain, index) => (
          <span
            key={index}
            className="grainrise-loading-grain"
            style={{
              left: grain.left,
              top: grain.top,
              "--grain-angle": grain.angle,
              "--grain-light": grain.light,
              "--grain-dark": grain.dark,
              animationDelay: grain.delay,
            }}
          />
        ))}
      </div>

      <div className="relative z-10 mb-8 transition-transform duration-700 ease-in-out transform hover:scale-105">
        <img
          src={Logo}
          alt="GrainRise Logo"
          className="h-12 md:h-14 object-contain drop-shadow-xs"
        />
      </div>

      <div
        className="relative z-10 text-green-700 font-bold text-lg md:text-xl tracking-wider mb-8"
      >
        {label}
      </div>

      <div className="relative z-10 flex items-center justify-center w-28 h-28 bg-amber-50/90 backdrop-blur-sm rounded-full shadow-[0_0_28px_rgba(217,119,6,0.16)] border border-amber-200/80">
        <div
          className="w-20 h-20 relative animate-spin will-change-transform"
          style={{
            animationDuration: "2s",
            animationTimingFunction: "cubic-bezier(0.4, 0, 0.2, 1)",
          }}
        >
          {grains.map((grain) => (
            <div
              key={grain.angle}
              className="absolute top-0 left-1/2 h-6 w-3 rounded-full shadow-sm animate-pulse"
              style={{
                background: `linear-gradient(to bottom, ${grain.light}, ${grain.mid} 58%, ${grain.dark})`,
                clipPath:
                  "polygon(50% 0%, 82% 18%, 100% 50%, 82% 82%, 50% 100%, 18% 82%, 0% 50%, 18% 18%)",
                transform: `translateX(-50%) rotate(${grain.angle}deg)`,
                transformOrigin: "50% 170%",
                animationDelay: `${grain.angle * 4}ms`,
              }}
            />
          ))}
        </div>
        <div className="absolute h-3 w-3 rounded-full bg-gradient-to-br from-lime-500 to-amber-500 shadow-[0_0_12px_rgba(234,179,8,0.65)] animate-pulse" />
      </div>
    </div>
  );
}
