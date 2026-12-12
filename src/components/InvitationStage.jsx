import { forwardRef, useRef } from "react";
import { SITE } from "../config/site.js";
import Logo from "./Logo.jsx";
import InvitationSleeve from "./InvitationSleeve.jsx";
import SlidingCard from "./SlidingCard.jsx";
import ComingSoon from "./ComingSoon.jsx";
import InvitationNavigation from "./InvitationNavigation.jsx";
import Carousel from "./Carousel.jsx";

/** Stesso palcoscenico per entrambe le modalità: cambia solo il contenuto del cartoncino. */
const InvitationStage = forwardRef(function InvitationStage({ done, onOpen }, cardRef) {
  const full = SITE.mode === "fullWebsite";
  const carousel = full && SITE.navigation === "carousel";
  const slotRef = useRef(null);
  return (
    <div className={"stage" + (done ? " done" : "") + (carousel ? " nav-carousel" : "")}>
      <div className="assembly">
        <InvitationSleeve />
        <SlidingCard ref={cardRef} deckle={full ? 0.55 : 0.25}>
          <Logo />
          {!full ? <ComingSoon />
            : carousel ? <div className="carousel-slot" ref={slotRef} aria-hidden="true"><i /><i /></div>
            : <InvitationNavigation pages={SITE.pages} onOpen={onOpen} tabbable={done} />}
        </SlidingCard>
      </div>
      {carousel && <Carousel onOpen={onOpen} tabbable={done} slotRef={slotRef} />}
      <p className="hint">Scorri verso il basso</p>
    </div>
  );
});
export default InvitationStage;
