import DisplaySetService from './DisplaySetService';

it("keeps a sort function's keepLast display sets last in both directions", () => {
  const byT = (a, b) => (a.t ?? Infinity) - (b.t ?? Infinity) || 0;
  byT.keepLast = ds => ds.t === undefined;
  const service = new DisplaySetService();
  const order = () => service.activeDisplaySets.map(ds => ds.id);

  service.activeDisplaySets = [{ id: 'none' }, { id: 'b', t: 2 }, { id: 'a', t: 1 }];
  service.sortDisplaySets(byT, 'ascending', true);
  expect(order()).toEqual(['a', 'b', 'none']);
  service.sortDisplaySets(byT, 'descending', true);
  expect(order()).toEqual(['b', 'a', 'none']);
});
