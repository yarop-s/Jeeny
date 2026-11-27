const base = import.meta.env.BASE_URL;

export default function AppDemo() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-paper font-body text-text">
      <div className="absolute left-[6vw] top-[8vh] right-[6vw] flex justify-between items-end">
        <h1 className="font-display font-extrabold text-[4vw] leading-none tracking-tight text-deep whitespace-nowrap">Watch the route decision change.</h1>
      </div>
      <div className="absolute left-[6vw] top-[19vh] bottom-[6vh] w-[22vw] flex flex-col gap-[1vh]">
        <img src={`${base}evidence/01-instant-dry-75kg-scooterB-recommendation.png`} crossOrigin="anonymous" alt="Instant tab, dry, 75 kg: Pro 600W recommended" className="h-[66vh] w-auto self-start shadow-[0_1vh_3vh_rgba(54,0,83,0.18)]" />
        <div className="text-[1.5vw] font-semibold text-deep leading-tight">Genuine capture · Instant · Pro 600W</div>
      </div>
      <div className="absolute left-[31vw] right-[6vw] top-[19vh] flex flex-col gap-[1.6vh]">
        <div className="flex gap-[1vw] text-[1.7vw] font-semibold text-deep">
          <span className="bg-bg px-[1vw] py-[0.6vh]">75 kg</span>
          <span className="bg-bg px-[1vw] py-[0.6vh]">ASU Main Gate → Shafa Badran</span>
          <span className="bg-bg px-[1vw] py-[0.6vh]">Runtime: dry → wet</span>
        </div>
        <div className="flex items-center gap-[1.6vw]">
          <div className="w-[8vw] font-display font-extrabold text-[2.6vw] text-deep">Dry</div>
          <div className="relative w-[44vw] aspect-[412/80] overflow-hidden">
            <img src={`${base}evidence/02-route-tab-dry-75kg-routeA-routeB-both-eligible.png`} crossOrigin="anonymous" alt="Dry: Route A and Route B both available" className="absolute max-w-none w-[106.8%] left-[-3.4%] top-[-850%]" />
          </div>
        </div>
        <div className="ml-[9.6vw] text-[1.8vw] font-bold text-deep"><span className="bg-accent px-[0.6vw]">Route A + Route B eligible</span></div>
        <div className="flex items-center gap-[1.6vw] mt-[1vh]">
          <div className="w-[8vw] font-display font-extrabold text-[2.6vw] text-primary">Wet</div>
          <div className="relative w-[44vw] aspect-[412/70] overflow-hidden">
            <img src={`${base}evidence/05-route-tab-wet-75kg-routeA-no-safe-routeB-eligible.png`} crossOrigin="anonymous" alt="Wet: Route A no safe scooter, Route B available" className="absolute max-w-none w-[106.8%] left-[-3.4%] top-[-957%]" />
          </div>
        </div>
        <div className="ml-[9.6vw] text-[1.8vw] font-bold text-deep">Route A: “No safe scooter on this route” · <span className="bg-accent px-[0.6vw]">Route B still eligible</span></div>
        <div className="mt-[1.6vh] border-t-2 border-deep/20 pt-[1.6vh] text-[1.5vw] text-muted leading-snug">Both routes 0.54 JOD · 5.2 min · simulated inputs. Gate reasons are not shown in the UI — see engine, next slides.</div>
      </div>
    </div>
  );
}
