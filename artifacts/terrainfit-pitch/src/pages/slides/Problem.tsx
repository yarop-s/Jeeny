export default function Problem() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-paper font-body text-text">
      <div className="absolute left-0 top-0 h-screen w-[40vw] bg-primary flex flex-col justify-between px-[5vw] py-[8vh] text-paper">
        <div className="text-[1.6vw] font-bold tracking-[0.12em]">TRACK 01 · JEENY MICRO-MOBILITY</div>
        <svg viewBox="0 0 400 260" className="w-full h-auto">
          <path d="M0 240 L120 240 L250 90 L400 70" fill="none" stroke="#FFF0F7" strokeWidth="10" strokeLinecap="round" strokeLinejoin="round" />
          <circle cx="40" cy="240" r="14" fill="#B4EB00" />
          <circle cx="380" cy="72" r="14" fill="#360053" stroke="#FFF0F7" strokeWidth="5" />
        </svg>
        <div className="font-display font-extrabold text-[4.2vw] leading-[0.95]">Short trip. Real climb.</div>
      </div>
      <div className="absolute left-[46vw] right-[6vw] top-[8vh] bottom-[8vh] flex flex-col justify-between">
        <h1 className="font-display font-extrabold text-[4.2vw] leading-[1.02] tracking-tight text-deep [text-wrap:balance]">A short trip can still be a difficult climb.</h1>
        <div className="flex flex-col">
          <div className="border-t-2 border-deep/20 py-[2.4vh] flex gap-[2vw] items-baseline">
            <span className="font-display font-extrabold text-[2.4vw] text-primary w-[4vw]">01</span>
            <span className="text-[2.3vw] font-semibold">Campus riders need a scooter that fits the route.</span>
          </div>
          <div className="border-t-2 border-deep/20 py-[2.4vh] flex gap-[2vw] items-baseline">
            <span className="font-display font-extrabold text-[2.4vw] text-primary w-[4vw]">02</span>
            <span className="text-[2.3vw] font-semibold">Distance alone cannot explain climb demand.</span>
          </div>
        </div>
        <div className="self-start bg-bg px-[1.6vw] py-[1.4vh] text-[1.8vw] font-semibold text-deep">Local demand still needs validation.</div>
      </div>
    </div>
  );
}
