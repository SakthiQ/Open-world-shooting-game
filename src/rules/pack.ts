/** What the hunter has earned. Pelts are only safe once they have been carried back and slept on. */
export class Pack {
  /** Dollars made from pelts already brought back. */
  money = 0;
  /** What each pelt taken today will pay. */
  carried: number[] = [];

  get carriedWorth(): number { return Math.round(this.carried.reduce((all, pays) => all + pays, 0) * 100) / 100; }

  add(pays: number): void { this.carried.push(pays); }

  /** Back safely: today's pelts are sold. */
  bringBack(): void {
    this.money = Math.round((this.money + this.carriedWorth) * 100) / 100;
    this.carried = [];
  }

  /** Pays for something with saved money. False if there is not enough. */
  spend(price: number): boolean {
    if (this.money < price) return false;
    this.money = Math.round((this.money - price) * 100) / 100;
    return true;
  }

  /** Beaten: today's pelts are gone, but never the money. */
  lose(): { pelts: number; worth: number } {
    const lost = { pelts: this.carried.length, worth: this.carriedWorth };
    this.carried = [];
    return lost;
  }
}
