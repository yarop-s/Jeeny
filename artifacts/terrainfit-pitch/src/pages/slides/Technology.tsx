export default function Technology() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg font-body text-text">
      <div className="absolute left-[6vw] top-[8vh] right-[6vw]">
        <h1 className="font-display font-extrabold text-[4.4vw] leading-none tracking-tight text-deep">Explain the decision before the ride.</h1>
        <div className="mt-[2vh] text-[2.2vw] font-semibold text-primary">Deterministic, physics-informed — not trained AI.</div>
      </div>
      <div className="absolute left-[6vw] right-[6vw] top-[36vh] flex items-stretch gap-[1vw]">
        <div className="flex-1 bg-paper px-[1.4vw] py-[3vh] flex flex-col gap-[2vh]">
          <span className="font-display font-extrabold text-[3.4vw] leading-none text-primary">1</span>
          <span className="text-[2vw] font-bold leading-tight">Zone + permit</span>
        </div>
        <div className="flex-1 bg-paper px-[1.4vw] py-[3vh] flex flex-col gap-[2vh]">
          <span className="font-display font-extrabold text-[3.4vw] leading-none text-primary">2</span>
          <span className="text-[2vw] font-bold leading-tight">Grade + wet grip</span>
        </div>
        <div className="flex-1 bg-paper px-[1.4vw] py-[3vh] flex flex-col gap-[2vh]">
          <span className="font-display font-extrabold text-[3.4vw] leading-none text-primary">3</span>
          <span className="text-[2vw] font-bold leading-tight">20% battery reserve</span>
        </div>
        <div className="flex-1 bg-paper px-[1.4vw] py-[3vh] flex flex-col gap-[2vh]">
          <span className="font-display font-extrabold text-[3.4vw] leading-none text-primary">4</span>
          <span className="text-[2vw] font-bold leading-tight">Peak motor power</span>
        </div>
        <div className="flex-1 bg-paper px-[1.4vw] py-[3vh] flex flex-col gap-[2vh]">
          <span className="font-display font-extrabold text-[3.4vw] leading-none text-primary">5</span>
          <span className="text-[2vw] font-bold leading-tight">Thermal + brakes</span>
        </div>
        <div className="w-[13vw] bg-accent px-[1.4vw] py-[3vh] flex flex-col justify-center">
          <span className="font-display font-extrabold text-[2.6vw] leading-tight text-deep">All pass → eligible</span>
        </div>
      </div>
      <div className="absolute left-[6vw] right-[6vw] bottom-[8vh] grid grid-cols-2 gap-[4vw] border-t-2 border-deep/20 pt-[2.4vh]">
        <div className="text-[2vw] font-semibold text-deep">Unknown terrain → no terrain-dependent pass.</div>
        <div className="text-[2vw] font-semibold text-deep">Vehicle verification flags are demo assumptions.</div>
      </div>
    </div>
  );
}
