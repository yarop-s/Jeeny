export default function Impact() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-paper font-body text-text">
      <div className="absolute left-[6vw] top-[8vh] right-[6vw] flex justify-between items-end">
        <h1 className="font-display font-extrabold text-[4.4vw] leading-none tracking-tight text-deep">Test value before setting prices.</h1>
        <div className="bg-deep text-paper px-[1.2vw] py-[0.8vh] text-[1.6vw] font-bold">PROPOSED MODELS</div>
      </div>
      <div className="absolute left-[6vw] right-[6vw] top-[30vh] grid grid-cols-3 gap-[2vw]">
        <div className="flex flex-col gap-[1.6vh] border-t-[0.8vh] border-primary pt-[2.4vh]">
          <div className="font-display font-extrabold text-[3.4vw] text-deep leading-none">Riders</div>
          <div className="text-[2.1vw] font-medium leading-snug">Route-fit clarity</div>
          <div className="text-[2.1vw] font-bold text-primary">→ pay per ride / pass</div>
        </div>
        <div className="flex flex-col gap-[1.6vh] border-t-[0.8vh] border-primary pt-[2.4vh]">
          <div className="font-display font-extrabold text-[3.4vw] text-deep leading-none">Operators</div>
          <div className="text-[2.1vw] font-medium leading-snug">Fewer mismatches (hypothesis)</div>
          <div className="text-[2.1vw] font-bold text-primary">→ service agreement</div>
        </div>
        <div className="flex flex-col gap-[1.6vh] border-t-[0.8vh] border-primary pt-[2.4vh]">
          <div className="font-display font-extrabold text-[3.4vw] text-deep leading-none">Universities</div>
          <div className="text-[2.1vw] font-medium leading-snug">Measured mobility trial</div>
          <div className="text-[2.1vw] font-bold text-primary">→ pilot partnership</div>
        </div>
      </div>
      <div className="absolute left-[6vw] right-[6vw] bottom-[8vh] bg-bg px-[2vw] py-[2.6vh] flex justify-between items-center gap-[2vw]">
        <div className="text-[2.1vw] font-bold text-deep">Measure: completion · energy · cost</div>
        <div className="text-[1.7vw] font-medium text-muted text-right">No validated prices, partners or results yet.</div>
      </div>
    </div>
  );
}
