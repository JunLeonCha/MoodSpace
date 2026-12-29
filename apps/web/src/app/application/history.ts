import { Snapshot } from "../domain/board";
export class History {
  private states: Snapshot[] = [];
  private cursor = -1;
  get canUndo() {
    return this.cursor > 0;
  }
  get canRedo() {
    return this.cursor < this.states.length - 1;
  }
  reset(value: Snapshot) {
    this.states = [structuredClone(value)];
    this.cursor = 0;
  }
  push(value: Snapshot) {
    if (JSON.stringify(this.states[this.cursor]) === JSON.stringify(value))
      return;
    this.states = this.states.slice(0, this.cursor + 1);
    this.states.push(structuredClone(value));
    if (this.states.length > 51) this.states.shift();
    this.cursor = this.states.length - 1;
  }
  undo() {
    return this.canUndo ? structuredClone(this.states[--this.cursor]) : null;
  }
  redo() {
    return this.canRedo ? structuredClone(this.states[++this.cursor]) : null;
  }
}
