const base = import.meta.env.BASE_URL;

export default function Cover() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg font-body text-text">
      <div className="absolute right-0 top-0 h-screen w-[44vw] bg-paper" />
      <div className="absolute right-0 bottom-0 h-[1.4vh] w-[44vw] bg-accent" />
      <img src={`${base}jeeny-original.png`} crossOrigin="anonymous" alt="Jeeny original logo" className="absolute right-[6vw] top-[50%] -translate-y-1/2 w-[32vw] h-auto" />
      <div className="absolute left-[6vw] top-[9vh] flex flex-col gap-[0.6vh]">
        <div className="text-[1.5vw] font-bold tracking-[0.12em] text-deep">MOBILITY × AI HACKATHON | FROM IDEA TO DEMO</div>
        <div className="text-[1.5vw] font-semibold text-primary">Track 01 · Jeeny Micro-Mobility</div>
      </div>
      <div className="absolute left-[6vw] top-[30vh] w-[48vw]">
        <h1 className="font-display font-extrabold text-[7.4vw] leading-[0.92] tracking-tight text-deep">JEENY TERRAINFIT</h1>
        <p className="mt-[4vh] font-display font-bold text-[3.6vw] leading-tight text-primary [text-wrap:balance]">Closest is not always capable.</p>
      </div>
      <div className="absolute left-[6vw] bottom-[9vh] flex items-center gap-[1.2vw]">
        <span className="inline-block w-[1.2vw] h-[1.2vw] rounded-full bg-accent" />
        <span className="text-[2vw] font-bold tracking-[0.1em]">TEAM UNEXPECTED</span>
      </div>
    </div>
  );
}
