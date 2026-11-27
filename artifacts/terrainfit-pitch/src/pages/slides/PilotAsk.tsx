const base = import.meta.env.BASE_URL;

export default function PilotAsk() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg font-body text-text">
      <div className="absolute left-[6vw] top-[8vh] w-[52vw]">
        <h1 className="font-display font-extrabold text-[4.6vw] leading-[1.02] tracking-tight text-deep [text-wrap:balance]">One route. One verified vehicle profile.</h1>
        <div className="mt-[4vh] flex items-center gap-[1vw] text-[2.2vw] font-bold">
          <span className="bg-paper px-[1.2vw] py-[1vh]">Validate</span>
          <span className="text-primary">→</span>
          <span className="bg-paper px-[1.2vw] py-[1vh]">Approved corridor</span>
          <span className="text-primary">→</span>
          <span className="bg-accent px-[1.2vw] py-[1vh] text-deep">Expand on evidence</span>
        </div>
      </div>
      <div className="absolute left-[6vw] bottom-[8vh] w-[52vw] flex items-center gap-[2vw]">
        <img src={`${base}jeeny-original.png`} crossOrigin="anonymous" alt="Jeeny original logo" className="w-[9vw] h-auto" />
        <div>
          <div className="text-[2vw] font-extrabold tracking-[0.1em] text-deep">TEAM UNEXPECTED</div>
          <div className="mt-[0.8vh] text-[2vw] font-medium">Ahmad Abu Touq · Yaarob Saadeddine · Ahmad Tarabieh</div>
          <div className="mt-[0.8vh] text-[1.5vw] text-muted">Shared ownership of the prototype</div>
        </div>
      </div>
      <div className="absolute right-0 top-0 h-screen w-[34vw] bg-primary text-paper px-[3vw] py-[8vh] flex flex-col justify-between">
        <div className="text-[1.8vw] font-bold tracking-[0.12em]">OUR ASK TO JEENY</div>
        <div className="flex flex-col gap-[4vh]">
          <div className="font-display font-extrabold text-[2.8vw] leading-tight border-t-2 border-paper/40 pt-[2vh]">Vehicle specifications</div>
          <div className="font-display font-extrabold text-[2.8vw] leading-tight border-t-2 border-paper/40 pt-[2vh]">Technical + operations review</div>
          <div className="font-display font-extrabold text-[2.8vw] leading-tight border-t-2 border-paper/40 pt-[2vh]">Approved pilot path</div>
        </div>
        <div className="text-[1.6vw] font-medium text-paper/85">Written approvals before any field riding.</div>
      </div>
    </div>
  );
}
