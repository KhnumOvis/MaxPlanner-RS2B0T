// Doors and gates that anyone can open and shut: the server's common door scripts run them, without a key, quest, toll or guard.
// Shut ones first, then the same doors standing open. tests/r73-walk-doors.mjs compares the list with the server's files.
export const ORDINARY_DOOR_IDS = Object.freeze([
  1506, 1508, 1512, 1513, 1516, 1519, 1530, 1533, 1536, 1539, 1542, 1544, 1551, 1553, 1557, 1558, 1596, 1597, 1598, 1599,
  2546, 2548, 2997, 3725, 3726, 3763, 3776, 4247, 4696,
  1507, 1511, 1514, 1515, 1517, 1520, 1531, 1534, 1537, 1540, 1543, 1545, 1552, 1556, 1560, 1561,
  2547, 2549, 2998, 3727, 3728, 3764, 3777, 4139, 4140, 4248, 4697
]);
