export default function Solution() {
  return (
    <div className="w-screen h-screen overflow-hidden relative bg-bg font-body text-text">
      <div className="absolute left-[6vw] top-[8vh] right-[6vw] flex justify-between items-start">
        <h1 className="font-display font-extrabold text-[4.6vw] leading-none tracking-tight text-deep">Match the scooter to the route.</h1>
        <div className="mt-[1vh] border-2 border-deep px-[1.2vw] py-[0.8vh] text-[1.6vw] font-bold text-deep whitespace-nowrap">Rider-only · local simulation</div>
      </div>
      <div className="absolute left-[6vw] right-[6vw] top-[34vh] grid grid-cols-4 gap-[1.6vw]">
        <div className="flex flex-col gap-[2vh]">
          <div className="font-display font-extrabold text-[5.4vw] leading-none text-primary">Choose</div>
          <div className="h-[0.8vh] bg-primary" />
          <div className="text-[2.1vw] font-medium leading-snug">Pickup + destination</div>
        </div>
        <div className="flex flex-col gap-[2vh]">
          <div className="font-display font-extrabold text-[5.4vw] leading-none text-primary">Analyze</div>
          <div className="h-[0.8vh] bg-primary" />
          <div className="text-[2.1vw] font-medium leading-snug">Modeled terrain on the route</div>
        </div>
        <div className="flex flex-col gap-[2vh]">
          <div className="font-display font-extrabold text-[5.4vw] leading-none text-primary">Check</div>
          <div className="h-[0.8vh] bg-primary" />
          <div className="text-[2.1vw] font-medium leading-snug">Five gates per nearby scooter</div>
        </div>
        <div className="flex flex-col gap-[2vh]">
          <div className="font-display font-extrabold text-[5.4vw] leading-none text-deep">Decide</div>
          <div className="h-[0.8vh] bg-deep" />
          <div className="text-[2.1vw] font-medium leading-snug">Eligible nearby scooter — or unavailable</div>
        </div>
      </div>
      <div className="absolute left-[6vw] right-[6vw] bottom-[8vh] grid grid-cols-2 gap-[1.6vw]">
        <div className="bg-accent px-[2vw] py-[2.4vh] text-[2.1vw] font-bold text-deep">Pass → recommend an eligible nearby unit</div>
        <div className="bg-paper border-2 border-deep/25 px-[2vw] py-[2.4vh] text-[2.1vw] font-bold text-deep">No pass → say unavailable, honestly</div>
      </div>
    </div>
  );
}
