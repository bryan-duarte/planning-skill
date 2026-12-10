import { type KeyboardEvent, type RefObject, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { CodeBlock } from "../../code/CodeBlock";
import { type ServiceEvent, type ServiceNode, type ServicesDiagram, parseServices, statesAtStep } from "./parseServices";

const PLAY_INTERVAL_MS = 2000;
const ARROW_DOT_DURATION = "1.2s";
const NO_EVENTS: ServiceEvent[] = [];
const PARENT_HEADER_HEIGHT_PX = 24;

interface Point {
  x: number;
  y: number;
}

interface ArrowGeometry {
  start: Point;
  end: Point;
  label: string;
}

type BoxRegistry = Map<string, HTMLElement>;

function boundaryPoint(rect: DOMRect, origin: DOMRect, toward: Point): Point {
  const center = { x: rect.left - origin.left + rect.width / 2, y: rect.top - origin.top + rect.height / 2 };
  const deltaX = toward.x - center.x;
  const deltaY = toward.y - center.y;
  const isSamePoint = deltaX === 0 && deltaY === 0;
  if (isSamePoint) return center;
  const scale = Math.min(
    deltaX === 0 ? Number.POSITIVE_INFINITY : rect.width / 2 / Math.abs(deltaX),
    deltaY === 0 ? Number.POSITIVE_INFINITY : rect.height / 2 / Math.abs(deltaY),
  );
  return { x: center.x + deltaX * scale, y: center.y + deltaY * scale };
}

function centerOf(rect: DOMRect, origin: DOMRect): Point {
  return { x: rect.left - origin.left + rect.width / 2, y: rect.top - origin.top + rect.height / 2 };
}

function nestedArrowEnds(childRect: DOMRect, parentRect: DOMRect, origin: DOMRect): { childTop: Point; parentHeader: Point } {
  const x = childRect.left - origin.left + childRect.width / 2;
  return {
    childTop: { x, y: childRect.top - origin.top },
    parentHeader: { x, y: parentRect.top - origin.top + PARENT_HEADER_HEIGHT_PX },
  };
}

function measureArrow(fromElement: HTMLElement, toElement: HTMLElement, origin: DOMRect): Pick<ArrowGeometry, "start" | "end"> {
  const fromRect = fromElement.getBoundingClientRect();
  const toRect = toElement.getBoundingClientRect();
  if (toElement.contains(fromElement)) {
    const { childTop, parentHeader } = nestedArrowEnds(fromRect, toRect, origin);
    return { start: childTop, end: parentHeader };
  }
  if (fromElement.contains(toElement)) {
    const { childTop, parentHeader } = nestedArrowEnds(toRect, fromRect, origin);
    return { start: parentHeader, end: childTop };
  }
  return {
    start: boundaryPoint(fromRect, origin, centerOf(toRect, origin)),
    end: boundaryPoint(toRect, origin, centerOf(fromRect, origin)),
  };
}

function measureArrows(stage: HTMLElement, boxes: BoxRegistry, events: ServiceEvent[]): ArrowGeometry[] {
  const origin = stage.getBoundingClientRect();
  return events.flatMap((event): ArrowGeometry[] => {
    const fromElement = boxes.get(event.from);
    const toElement = boxes.get(event.to);
    if (!fromElement || !toElement) return [];
    return [{ ...measureArrow(fromElement, toElement, origin), label: event.label }];
  });
}

function useArrowGeometry(stageRef: RefObject<HTMLDivElement>, boxes: BoxRegistry, events: ServiceEvent[]): ArrowGeometry[] {
  const [arrows, setArrows] = useState<ArrowGeometry[]>([]);

  useLayoutEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;
    const remeasure = (): void => setArrows(measureArrows(stage, boxes, events));
    remeasure();
    const observer = new ResizeObserver(remeasure);
    observer.observe(stage);
    return () => observer.disconnect();
  }, [stageRef, boxes, events]);

  return arrows;
}

interface ServiceBoxProps {
  service: ServiceNode;
  states: Record<string, Record<string, string>>;
  changedTargets: ReadonlySet<string>;
  activeServices: ReadonlySet<string>;
  registerBox: (name: string, element: HTMLElement | null) => void;
}

function ServiceBox({ service, states, changedTargets, activeServices, registerBox }: ServiceBoxProps) {
  const serviceState = states[service.name] ?? {};
  const isActive = activeServices.has(service.name);
  return (
    <div className={`service-box${isActive ? " is-active" : ""}`} ref={(element) => registerBox(service.name, element)}>
      <div className="service-name">
        {service.name}
        {service.label && <span className="service-label">{service.label}</span>}
      </div>
      {Object.entries(serviceState).length > 0 && (
        <dl className="service-state">
          {Object.entries(serviceState).map(([key, stateValue]) => (
            <div key={key} className={changedTargets.has(`${service.name}.${key}`) ? "is-changed" : undefined}>
              <dt>{key}</dt>
              <dd>{stateValue}</dd>
            </div>
          ))}
        </dl>
      )}
      {service.children.length > 0 && (
        <div className="service-children">
          {service.children.map((child) => (
            <ServiceBox
              key={child.name}
              service={child}
              states={states}
              changedTargets={changedTargets}
              activeServices={activeServices}
              registerBox={registerBox}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function ArrowOverlay({ arrows, stepIndex }: { arrows: ArrowGeometry[]; stepIndex: number }) {
  return (
    <svg className="service-arrows" aria-hidden="true">
      <defs>
        <marker id="service-arrow-head" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">
          <path d="M0,0 L10,5 L0,10 z" className="service-arrow-head" />
        </marker>
      </defs>
      {arrows.map((arrow, arrowIndex) => {
        const pathData = `M${arrow.start.x},${arrow.start.y} L${arrow.end.x},${arrow.end.y}`;
        return (
          <g key={`${stepIndex}-${arrowIndex}`}>
            <path d={pathData} className="service-arrow-line" markerEnd="url(#service-arrow-head)" />
            <circle r="4" className="service-arrow-dot">
              <animateMotion dur={ARROW_DOT_DURATION} repeatCount="indefinite" path={pathData} />
            </circle>
          </g>
        );
      })}
    </svg>
  );
}

function StepEvents({ diagram, stepIndex }: { diagram: ServicesDiagram; stepIndex: number }) {
  const step = diagram.steps[stepIndex];
  if (!step) return null;
  const hasDetails = step.events.length > 0 || step.updates.length > 0;
  return (
    <div className="service-step-detail">
      <p className="service-step-caption">{step.caption}</p>
      {step.note && <p className="service-step-note">{step.note}</p>}
      {hasDetails && (
        <ul className="service-step-list">
          {step.events.map((event, eventIndex) => (
            <li key={`event-${eventIndex}`}>
              <code>
                {event.from} → {event.to}
              </code>{" "}
              {event.label}
              {event.note && <span className="service-step-note"> {event.note}</span>}
            </li>
          ))}
          {step.updates.map((update, updateIndex) => (
            <li key={`update-${updateIndex}`}>
              <code>
                {update.target} = {update.value}
              </code>
              {update.note && <span className="service-step-note"> {update.note}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function ServicesStage({ diagram }: { diagram: ServicesDiagram }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const [boxes] = useState<BoxRegistry>(() => new Map());
  const [selectedStepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const lastStepIndex = Math.max(diagram.steps.length - 1, 0);
  const stepIndex = Math.min(selectedStepIndex, lastStepIndex);
  const step = diagram.steps[stepIndex];
  const events = step?.events ?? NO_EVENTS;
  const arrows = useArrowGeometry(stageRef, boxes, events);
  const states = statesAtStep(diagram, stepIndex);
  const changedTargets = new Set(step?.updates.map((update) => update.target));
  const activeServices = new Set(events.flatMap((event) => [event.from, event.to]));

  const registerBox = useCallback(
    (name: string, element: HTMLElement | null) => {
      if (element) boxes.set(name, element);
      else boxes.delete(name);
    },
    [boxes],
  );

  useEffect(() => {
    if (!isPlaying) return;
    if (stepIndex >= lastStepIndex) {
      setIsPlaying(false);
      return;
    }
    const timer = window.setTimeout(() => setStepIndex((current) => current + 1), PLAY_INTERVAL_MS);
    return () => window.clearTimeout(timer);
  }, [isPlaying, stepIndex, lastStepIndex]);

  const goToStep = (nextIndex: number): void => {
    setIsPlaying(false);
    setStepIndex(Math.min(Math.max(nextIndex, 0), lastStepIndex));
  };

  const togglePlay = (): void => {
    if (stepIndex >= lastStepIndex) setStepIndex(0);
    setIsPlaying((current) => !current);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    if (event.key === "ArrowLeft") goToStep(stepIndex - 1);
    if (event.key === "ArrowRight") goToStep(stepIndex + 1);
  };

  return (
    <figure className="services">
      <figcaption className="fence-caption">
        <span className="fence-kind">Services</span>
        {diagram.title && <span className="fence-title">{diagram.title}</span>}
      </figcaption>
      {diagram.summary && <p className="services-summary">{diagram.summary}</p>}
      <div className="services-stage" ref={stageRef}>
        {diagram.services.map((service) => (
          <ServiceBox
            key={service.name}
            service={service}
            states={states}
            changedTargets={changedTargets}
            activeServices={activeServices}
            registerBox={registerBox}
          />
        ))}
        <ArrowOverlay arrows={arrows} stepIndex={stepIndex} />
      </div>
      <div className="services-controls" role="toolbar" aria-label="Step controls" onKeyDown={handleKeyDown}>
        <button type="button" onClick={() => goToStep(stepIndex - 1)} disabled={stepIndex === 0} aria-label="Previous step">
          ←
        </button>
        <button type="button" onClick={togglePlay} disabled={diagram.steps.length < 2}>
          {isPlaying ? "Pause" : "Play"}
        </button>
        <button type="button" onClick={() => goToStep(stepIndex + 1)} disabled={stepIndex >= lastStepIndex} aria-label="Next step">
          →
        </button>
        <span className="services-progress">
          {diagram.steps.length === 0 ? "No steps" : `Step ${stepIndex + 1} / ${diagram.steps.length}`}
        </span>
      </div>
      <StepEvents diagram={diagram} stepIndex={stepIndex} />
    </figure>
  );
}

export function ServicesPlayer({ source }: { source: string }) {
  const { diagram, errors } = useMemo(() => parseServices(source), [source]);
  if (errors.length > 0) return <CodeBlock code={source} language="services" error={errors.join(" ")} />;
  return <ServicesStage diagram={diagram} />;
}
