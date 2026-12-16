// 大陆跨区后，休眠敌兵不会再执行脱战逻辑。交互和存记与更新循环使用同一范围。
export function inEnemyUpdateRange(hero, enemy) {
  return Math.hypot(enemy.x - hero.x, enemy.y - hero.y) <= 1350;
}

// 洞窟只检查当前房间。近身交互可指定更小的距离，保留各自的触发边界。
export function hasActiveCombat(app, nearDistance = null, overworldEnemies = app.enemies) {
  const cave = app.worldState.activeCave;
  const enemies = cave ? cave.enemies : overworldEnemies;
  return (enemies || []).some((e) => {
    if (!e || e.hiddenMigrated || e.standDown || e.yielded || e.animState === 'dead'
      || e.animState === 'mercy_kneel' || e.alertState !== 'combat') return false;
    if (nearDistance != null) {
      return Math.hypot(e.x - app.hero.x, e.y - app.hero.y) < nearDistance;
    }
    return Boolean(cave) || inEnemyUpdateRange(app.hero, e);
  });
}
