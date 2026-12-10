export interface ServiceNode {
  name: string;
  label?: string;
  state: Record<string, string>;
  children: ServiceNode[];
}

export interface ServiceEvent {
  from: string;
  to: string;
  label: string;
  note?: string;
}

export interface ServiceUpdate {
  target: string;
  service: string;
  key: string;
  value: string;
  note?: string;
}

export interface ServiceStep {
  caption: string;
  note?: string;
  events: ServiceEvent[];
  updates: ServiceUpdate[];
}

export interface ServicesDiagram {
  services: ServiceNode[];
  title?: string;
  summary?: string;
  steps: ServiceStep[];
}

export interface ServicesParse {
  diagram: ServicesDiagram;
  errors: string[];
}

const COMMENT_PREFIX = "%%";
const TAB_WIDTH = 2;
const SERVICE_LINE = /^service\s+([\w-]+)(?:\s+"([^"]*)")?\s*$/;
const STATE_LINE = /^state\s+([\w-]+)\s*=\s*(.*)$/;
const STEP_LINE = /^(start|step)\s+"([^"]*)"\s*$/;
const HEADER_LINE = /^(title|summary)\s+"([^"]*)"\s*$/;
const EVENT_LINE = /^([\w-]+)\s*->\s*([\w-]+)\s*:\s*(.*)$/;
const UPDATE_LINE = /^([\w-]+)\.([\w-]+)\s*=\s*(.*)$/;
const NOTE_LINE = /^>\s?(.*)$/;

interface ServiceFrame {
  indent: number;
  node: ServiceNode;
}

interface ParserState {
  diagram: ServicesDiagram;
  errors: string[];
  serviceStack: ServiceFrame[];
  serviceNames: Set<string>;
  currentStep: ServiceStep | null;
}

function indentWidth(line: string): number {
  const leading = /^[ \t]*/.exec(line)?.[0] ?? "";
  return [...leading].reduce((width, character) => width + (character === "\t" ? TAB_WIDTH : 1), 0);
}

function popFramesAtOrBelow(stack: ServiceFrame[], indent: number): void {
  while ((stack.at(-1)?.indent ?? -1) >= indent) stack.pop();
}

function addService(state: ParserState, indent: number, match: RegExpExecArray): void {
  const [, name = "", label] = match;
  popFramesAtOrBelow(state.serviceStack, indent);
  const node: ServiceNode = { name, label, state: {}, children: [] };
  const parent = state.serviceStack.at(-1)?.node;
  if (parent) parent.children.push(node);
  else state.diagram.services.push(node);
  state.serviceStack.push({ indent, node });
  state.serviceNames.add(name);
}

function addState(state: ParserState, indent: number, match: RegExpExecArray, lineNumber: number): void {
  popFramesAtOrBelow(state.serviceStack, indent);
  const owner = state.serviceStack.at(-1)?.node;
  if (!owner) {
    state.errors.push(`Line ${lineNumber}: "state" must sit inside a service.`);
    return;
  }
  owner.state[match[1] ?? ""] = match[2]?.trim() ?? "";
}

function attachNote(step: ServiceStep, note: string): void {
  const lastUpdate = step.updates.at(-1);
  const lastEvent = step.events.at(-1);
  if (lastUpdate) lastUpdate.note = note;
  else if (lastEvent) lastEvent.note = note;
  else step.note = step.note ? `${step.note} ${note}` : note;
}

function parseStepLine(state: ParserState, step: ServiceStep, content: string, lineNumber: number): void {
  const noteMatch = NOTE_LINE.exec(content);
  if (noteMatch) {
    attachNote(step, noteMatch[1] ?? "");
    return;
  }
  const eventMatch = EVENT_LINE.exec(content);
  if (eventMatch) {
    const [, from = "", to = "", label = ""] = eventMatch;
    for (const name of [from, to]) {
      if (!state.serviceNames.has(name)) state.errors.push(`Line ${lineNumber}: unknown service "${name}".`);
    }
    step.events.push({ from, to, label: label.trim() });
    return;
  }
  const updateMatch = UPDATE_LINE.exec(content);
  if (updateMatch) {
    const [, service = "", key = "", value = ""] = updateMatch;
    if (!state.serviceNames.has(service)) state.errors.push(`Line ${lineNumber}: unknown service "${service}".`);
    step.updates.push({ target: `${service}.${key}`, service, key, value: value.trim() });
    return;
  }
  state.errors.push(`Line ${lineNumber}: cannot read "${content}".`);
}

function parseLine(state: ParserState, rawLine: string, lineNumber: number): void {
  const content = rawLine.trim();
  if (content === "" || content.startsWith(COMMENT_PREFIX)) return;
  const indent = indentWidth(rawLine);

  const stepMatch = STEP_LINE.exec(content);
  if (stepMatch) {
    state.currentStep = { caption: stepMatch[2] ?? "", events: [], updates: [] };
    state.diagram.steps.push(state.currentStep);
    return;
  }
  if (state.currentStep) {
    parseStepLine(state, state.currentStep, content, lineNumber);
    return;
  }
  const headerMatch = HEADER_LINE.exec(content);
  if (headerMatch) {
    state.diagram[headerMatch[1] === "title" ? "title" : "summary"] = headerMatch[2];
    return;
  }
  const serviceMatch = SERVICE_LINE.exec(content);
  if (serviceMatch) {
    addService(state, indent, serviceMatch);
    return;
  }
  const stateMatch = STATE_LINE.exec(content);
  if (stateMatch) {
    addState(state, indent, stateMatch, lineNumber);
    return;
  }
  state.errors.push(`Line ${lineNumber}: cannot read "${content}".`);
}

export function parseServices(source: string): ServicesParse {
  const state: ParserState = {
    diagram: { services: [], steps: [] },
    errors: [],
    serviceStack: [],
    serviceNames: new Set(),
    currentStep: null,
  };
  source.split("\n").forEach((rawLine, lineIndex) => parseLine(state, rawLine, lineIndex + 1));
  if (state.diagram.services.length === 0) state.errors.push("The diagram declares no service.");
  return { diagram: state.diagram, errors: state.errors };
}

export function initialStates(services: ServiceNode[]): Record<string, Record<string, string>> {
  const statesByService: Record<string, Record<string, string>> = {};
  const pending = [...services];
  while (pending.length > 0) {
    const service = pending.shift() as ServiceNode;
    statesByService[service.name] = { ...service.state };
    pending.push(...service.children);
  }
  return statesByService;
}

export function statesAtStep(diagram: ServicesDiagram, stepIndex: number): Record<string, Record<string, string>> {
  const statesByService = initialStates(diagram.services);
  for (const step of diagram.steps.slice(0, stepIndex + 1)) {
    for (const update of step.updates) {
      statesByService[update.service] = { ...statesByService[update.service], [update.key]: update.value };
    }
  }
  return statesByService;
}
