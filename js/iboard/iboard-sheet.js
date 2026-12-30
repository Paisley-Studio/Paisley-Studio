/* Paisley iBoard: the formula sheets. Words only, so node can test it (functions/test/iboard-words.test.js).
     LIST   [{ tab, topic, name, law, where, calc }]     calc: the id of its calculator in iboard-formulas.js, or ''
   One row: name | formula | what the letters mean | calculator. Chemistry and Biology come from their calculators. */
var IBoardSheet = (function () {
  'use strict';
  var F = IBoardFormulas;
  var PAGES = {
    Maths: {
      'Area and perimeter': [
        'Rectangle|A = l × w|l length, w width', 'Perimeter of a rectangle|P = 2(l + w)|l length, w width', 'Square|A = s²,  P = 4s|s side',
        'Triangle|A = ½ × b × h|b base, h height at a right angle to it|trir', 'Triangle, two sides and the angle between|A = ½ab sin C|a, b sides, C the angle between them',
        'Triangle, three sides (Heron)|A = √(s(s − a)(s − b)(s − c))|s = (a + b + c) ÷ 2', 'Parallelogram|A = b × h|b base, h height|para', 'Trapezium|A = ½(a + b)h|a, b the parallel sides, h height',
        'Kite or rhombus|A = ½ × p × q|p, q the diagonals', 'Regular polygon|A = ½ × P × a|P perimeter, a from the centre to the middle of a side'
      ],
      'Circles': [
        'Circumference|C = 2πr = πd|r radius, d diameter|circ', 'Area of a circle|A = πr²|r radius|carea', 'Arc length|L = θ/360 × 2πr|θ angle in degrees|arc', 'Area of a sector|A = θ/360 × πr²|θ angle in degrees|sector',
        'Area of a segment|A = θ/360 × πr² − ½r² sin θ|θ angle in degrees', 'Perimeter of a sector|P = 2r + θ/360 × 2πr|θ angle in degrees', 'Ring (annulus)|A = π(R² − r²)|R outer radius, r inner radius', 'Oval (ellipse)|A = πab|a, b half of each width'
      ],
      'Volume': [
        'Cube|V = s³|s side', 'Cuboid|V = l × w × h|l length, w width, h height', 'Prism|V = A × L|A area of the end, L length|prism', 'Cylinder|V = πr²h|r radius, h height|cylv', 'Cone|V = ⅓πr²h|r radius, h height|conev',
        'Pyramid|V = ⅓ × A × h|A area of the base, h height|pyramid', 'Sphere|V = 4/3 × πr³|r radius|sphv', 'Hemisphere|V = ⅔πr³|r radius', 'Frustum|V = ⅓πh(R² + Rr + r²)|R, r the two radii, h height', 'Mass and density|mass = density × volume|the units must match'
      ],
      'Surface area': [
        'Cube|A = 6s²|s side', 'Cuboid|A = 2(lw + lh + wh)|l length, w width, h height', 'Cylinder, closed|A = 2πr² + 2πrh|r radius, h height', 'Cylinder, curved part|A = 2πrh|r radius, h height|cylc',
        'Cone, whole|A = πr² + πrl|l slant height', 'Cone, curved part|A = πrl|l slant height|conec', 'Slant height of a cone|l = √(r² + h²)|r radius, h height', 'Sphere|A = 4πr²|r radius|spha', 'Hemisphere, solid|A = 3πr²|r radius', 'Frustum, curved part|A = π(R + r)l|l slant height'
      ],
      'Triangles and angles': [
        'Pythagoras|a² + b² = c²|c the longest side, opposite the right angle|pyth', 'Sine|sin θ = opposite ÷ hypotenuse|in a right-angled triangle', 'Cosine|cos θ = adjacent ÷ hypotenuse|in a right-angled triangle', 'Tangent|tan θ = opposite ÷ adjacent|in a right-angled triangle',
        'Sine rule|a ÷ sin A = b ÷ sin B = c ÷ sin C|each side is opposite its angle|sine', 'Cosine rule, a side|a² = b² + c² − 2bc cos A|A is opposite a|cosine', 'Cosine rule, an angle|cos A = (b² + c² − a²) ÷ 2bc|A is opposite a', 'Exact values|sin 30° = ½,  sin 45° = √2/2,  sin 60° = √3/2|cos 60° = ½,  cos 45° = √2/2,  cos 30° = √3/2',
        'Exact values of tan|tan 30° = 1/√3,  tan 45° = 1,  tan 60° = √3|', 'Angles in a polygon|total = (n − 2) × 180°|n number of sides', 'One outside angle|360° ÷ n|of a regular polygon with n sides', 'Pythagoras in 3D|d² = l² + w² + h²|d the diagonal of a box'
      ],
      'Trigonometric identities': [
        'Tangent|tan θ = sin θ ÷ cos θ|', 'Squares|sin²θ + cos²θ = 1|', 'Secant|1 + tan²θ = sec²θ|', 'Cosecant|1 + cot²θ = cosec²θ|', 'Sum, sine|sin(A ± B) = sin A cos B ± cos A sin B|', 'Sum, cosine|cos(A ± B) = cos A cos B ∓ sin A sin B|', 'Sum, tangent|tan(A ± B) = (tan A ± tan B) ÷ (1 ∓ tan A tan B)|',
        'Double angle, sine|sin 2A = 2 sin A cos A|', 'Double angle, cosine|cos 2A = cos²A − sin²A = 2cos²A − 1 = 1 − 2sin²A|', 'Double angle, tangent|tan 2A = 2 tan A ÷ (1 − tan²A)|', 'Radians|π radians = 180°|', 'Arc and sector in radians|L = rθ,  A = ½r²θ|θ in radians'
      ],
      'Algebra': [
        'Quadratic formula|x = (−b ± √(b² − 4ac)) ÷ 2a|for ax² + bx + c = 0', 'Discriminant|b² − 4ac|more than 0: two roots, 0: one, less than 0: none', 'Completing the square|x² + bx + c = (x + b/2)² − (b/2)² + c|', 'Turning point|x = −b ÷ 2a|of y = ax² + bx + c', 'Sum and product of roots|α + β = −b/a,  αβ = c/a|of ax² + bx + c = 0',
        'Difference of two squares|a² − b² = (a + b)(a − b)|', 'Perfect squares|(a ± b)² = a² ± 2ab + b²|', 'Cubes|a³ ± b³ = (a ± b)(a² ∓ ab + b²)|', 'Direct proportion|y = kx|k stays the same', 'Inverse proportion|y = k ÷ x|k stays the same'
      ],
      'Indices, surds and logs': [
        'Multiply|aᵐ × aⁿ = aᵐ⁺ⁿ|', 'Divide|aᵐ ÷ aⁿ = aᵐ⁻ⁿ|', 'Power of a power|(aᵐ)ⁿ = aᵐⁿ|', 'Zero and negative powers|a⁰ = 1,  a⁻ⁿ = 1 ÷ aⁿ|a is not 0', 'Fraction powers|a^(m/n) = ⁿ√(aᵐ)|', 'Surds|√a × √b = √(ab),  √a ÷ √b = √(a/b)|', 'Meaning of a log|logₐ x = n  means  aⁿ = x|', 'Adding logs|log x + log y = log(xy)|', 'Subtracting logs|log x − log y = log(x/y)|', 'Power in a log|log xⁿ = n log x|', 'Change of base|logₐ x = log x ÷ log a|'
      ],
      'Coordinates and lines': [
        'Straight line|y = mx + c|m gradient, c where it crosses the y axis', 'Gradient|m = (y₂ − y₁) ÷ (x₂ − x₁)|', 'Line through a point|y − y₁ = m(x − x₁)|', 'Midpoint|((x₁ + x₂)/2, (y₁ + y₂)/2)|', 'Distance between two points|d = √((x₂ − x₁)² + (y₂ − y₁)²)|', 'Parallel lines|m₁ = m₂|', 'Perpendicular lines|m₁ × m₂ = −1|', 'Circle|(x − a)² + (y − b)² = r²|centre (a, b), radius r'
      ],
      'Sequences and series': [
        'Arithmetic, nth term|a + (n − 1)d|a first term, d difference|nth', 'Arithmetic, sum|S = n/2 × (2a + (n − 1)d)|n terms', 'Arithmetic, sum from the ends|S = n/2 × (a + l)|l last term', 'Geometric, nth term|a × rⁿ⁻¹|r ratio', 'Geometric, sum|S = a(1 − rⁿ) ÷ (1 − r)|r is not 1', 'Sum to infinity|S = a ÷ (1 − r)|r between −1 and 1', 'Sum of 1 to n|n(n + 1) ÷ 2|', 'Sum of squares|n(n + 1)(2n + 1) ÷ 6|', 'Binomial|(1 + x)ⁿ = 1 + nx + n(n − 1)x²/2! + …|'
      ],
      'Differentiation': [
        'Power|y = axⁿ,  dy/dx = anxⁿ⁻¹|', 'Turning points|dy/dx = 0|d²y/dx² more than 0: minimum, less than 0: maximum', 'Product rule|(uv)′ = u′v + uv′|', 'Quotient rule|(u/v)′ = (u′v − uv′) ÷ v²|', 'Chain rule|dy/dx = dy/du × du/dx|', 'Sine and cosine|(sin x)′ = cos x,  (cos x)′ = −sin x|x in radians', 'Tangent|(tan x)′ = sec²x|x in radians', 'e and ln|(eˣ)′ = eˣ,  (ln x)′ = 1/x|', 'First principles|f′(x) = limit of (f(x + h) − f(x)) ÷ h|as h goes to 0'
      ],
      'Integration': [
        'Power|∫ axⁿ dx = axⁿ⁺¹ ÷ (n + 1) + c|n is not −1', 'Area under a curve|A = ∫ y dx|from x = a to x = b', 'Area between two curves|A = ∫ (top − bottom) dx|', 'Volume turned round the x axis|V = π ∫ y² dx|', 'By parts|∫ u v′ dx = uv − ∫ u′v dx|', 'Reciprocal|∫ 1/x dx = ln x + c|x more than 0', 'Exponential|∫ eˣ dx = eˣ + c|', 'Sine and cosine|∫ sin x dx = −cos x + c,  ∫ cos x dx = sin x + c|x in radians', 'Trapezium rule|A ≈ h/2 × (y₀ + yₙ + 2(the ys in between))|h width of each strip'
      ],
      'Statistics': [
        'Mean|mean = total ÷ how many||stats', 'Mean from a table|mean = Σfx ÷ Σf|f how often each x appears', 'Median position|(n + 1) ÷ 2|n numbers in order', 'Range|largest − smallest||stats', 'Interquartile range|IQR = Q₃ − Q₁||stats', 'Standard deviation|σ = √(Σ(x − mean)² ÷ n)||stats', 'Frequency density|frequency ÷ class width|the height of a histogram bar', 'Outliers|below Q₁ − 1.5 × IQR or above Q₃ + 1.5 × IQR|', 'Standard score|z = (x − mean) ÷ σ|'
      ],
      'Probability': [
        'Probability|P = ways it can happen ÷ all the ways|when all are equally likely', 'Not happening|P(not A) = 1 − P(A)|', 'A or B|P(A or B) = P(A) + P(B) − P(A and B)|', 'A and B, independent|P(A and B) = P(A) × P(B)|', 'A given B|P(A given B) = P(A and B) ÷ P(B)|', 'Expected number|probability × number of tries|', 'Arrangements|n! = n × (n − 1) × … × 1|', 'Permutations|nPr = n! ÷ (n − r)!|order matters', 'Combinations|nCr = n! ÷ (r!(n − r)!)|order does not matter', 'Binomial distribution|P(X = r) = nCr × pʳ × (1 − p)ⁿ⁻ʳ|'
      ],
      'Percentages and money': [
        'Percentage of an amount|part = % ÷ 100 × whole||percent', 'Percentage change|change ÷ start × 100||change', 'Finding the original|new amount ÷ multiplier|such as ÷ 1.2 after a 20% rise', 'Simple interest|I = P × r × t ÷ 100|P amount, r rate %, t years|simple', 'Compound interest|A = P × (1 + r/100)ᵗ|P amount, r rate %, t years|compound', 'Profit|selling price − cost price|', 'Percentage error|error ÷ true value × 100|', 'Speed|speed = distance ÷ time||speed'
      ],
      'Vectors and matrices': [
        'Length of a vector|√(x² + y²)|√(x² + y² + z²) in 3D', 'Scalar product|a · b = x₁x₂ + y₁y₂|', 'Angle between vectors|cos θ = a · b ÷ (length of a × length of b)|', 'Determinant, 2 by 2|ad − bc|of the matrix (a b; c d)', 'Inverse, 2 by 2|1 ÷ (ad − bc) × (d −b; −c a)|when ad − bc is not 0', 'From A to B|AB = b − a|a, b the position vectors'
      ]
    },
    Physics: {
      'Motion': [
        'Speed|v = s ÷ t|s distance in m, t time in s|speed', 'Acceleration|a = (v − u) ÷ t|u start speed, v final speed|suvat', 'Final speed|v = u + at|steady acceleration|suvat', 'Distance|s = ut + ½at²|steady acceleration|suvat', 'Speed and distance|v² = u² + 2as|steady acceleration|suvat', 'Distance from the average speed|s = ½(u + v)t|steady acceleration|suvat', 'Speed-time graph|gradient = acceleration,  area = distance|', 'Relative speed|towards: add,  same way: subtract|', 'Projectile, across|x = u cos θ × t|θ angle above the ground', 'Projectile, up|y = u sin θ × t − ½gt²|', 'Range of a projectile|R = u² sin 2θ ÷ g|on level ground', 'Greatest height|H = (u sin θ)² ÷ 2g|'
      ],
      'Forces': [
        'Newton’s second law|F = m × a|F force in N, m mass in kg, a in m/s²|newton', 'Weight|W = m × g|g = 9.8 N/kg on Earth|weight', 'Spring (Hooke)|F = k × e|k spring constant in N/m, e extension in m|hooke', 'Moment|M = F × d|d distance from the pivot, at a right angle|moment', 'Balanced|clockwise moments = anticlockwise moments|', 'Friction|F = μN|μ coefficient, N normal force', 'Slope|along: mg sin θ,  into it: mg cos θ|θ angle of the slope', 'Law of gravitation|F = G × M × m ÷ r²|G = 6.67 × 10⁻¹¹ N m²/kg²|gravforce', 'Gravitational field strength|g = GM ÷ r²|'
      ],
      'Momentum': [
        'Momentum|p = m × v|in kg m/s|momentum', 'Conservation|m₁u₁ + m₂u₂ = m₁v₁ + m₂v₂|no outside force', 'Force and momentum|F = (mv − mu) ÷ t|', 'Impulse|J = F × t|the change in momentum|impulse'
      ],
      'Energy': [
        'Work done|W = F × s|s distance moved in the direction of the force|work', 'Kinetic energy|E = ½mv²|m mass in kg, v speed in m/s|kinetic', 'Gravitational potential energy|E = mgh|h height in m|gravity', 'Energy in a spring|E = ½ke²|k spring constant, e extension|elastic', 'Falling, no air resistance|v = √(2gh)|h height it falls', 'Mass and energy|E = mc²|c = 3 × 10⁸ m/s|einstein', 'Energy used at home|kWh = kW × hours|1 kWh = 3,600,000 J', 'Cost|cost = kWh × price of one kWh|'
      ],
      'Power and efficiency': [
        'Power|P = E ÷ t|E energy in J, t time in s|ept', 'Power from work|P = W ÷ t|W work done in J', 'Power of something moving|P = F × v|F force, v speed|pfv', 'Efficiency, energy|useful energy out ÷ total energy in × 100||eff', 'Efficiency, power|useful power out ÷ total power in × 100||effp'
      ],
      'Electricity': [
        'Ohm’s law|V = I × R|V voltage, I current, R resistance|ohm', 'Electrical power|P = V × I|P power in W|power', 'Power and resistance|P = I²R|I current, R resistance|heatw', 'Power from voltage|P = V² ÷ R|V voltage, R resistance|pv2', 'Charge|Q = I × t|Q charge in C, t time in s|charge', 'Energy and charge|E = Q × V|Q charge, V voltage|evq', 'Electrical energy|E = V × I × t|t time in s|vit',
        'Resistors in series|R = R₁ + R₂ + R₃|', 'Resistors in parallel|1/R = 1/R₁ + 1/R₂ + 1/R₃|', 'Two in parallel|R = R₁R₂ ÷ (R₁ + R₂)|', 'Series circuit|current is the same, voltages add up|', 'Parallel circuit|voltage is the same, currents add up|', 'Resistance of a wire|R = ρL ÷ A|ρ resistivity, L length, A area|resist', 'EMF and internal resistance|E = I(R + r)|r internal resistance', 'Potential divider|V₁ = V × R₁ ÷ (R₁ + R₂)|'
      ],
      'Static electricity and capacitors': [
        'Coulomb’s law|F = kQ₁Q₂ ÷ r²|k = 8.99 × 10⁹ N m²/C²', 'Electric field|E = F ÷ Q|in N/C', 'Field between plates|E = V ÷ d|d gap between the plates', 'Capacitance|C = Q ÷ V|in farads', 'Energy in a capacitor|E = ½CV²|', 'Capacitors in parallel|C = C₁ + C₂|', 'Capacitors in series|1/C = 1/C₁ + 1/C₂|', 'Discharging|V = V₀ × e^(−t/RC)|RC is the time constant'
      ],
      'Magnetism': [
        'Force on a wire|F = B × I × L|B field in tesla, at a right angle|wire', 'Force on a moving charge|F = BQv|at a right angle to the field', 'Transformer|Vs ÷ Vp = Ns ÷ Np|N number of turns|transf', 'Transformer, 100% efficient|Vp × Ip = Vs × Is|', 'Magnetic flux|Φ = B × A|', 'Induced voltage|V = N × change in flux ÷ time|Faraday’s law'
      ],
      'Density and pressure': [
        'Density|ρ = m ÷ V|m mass, V volume|density', 'Pressure|p = F ÷ A|F force in N, A area in m²|pressure', 'Pressure in a liquid|p = hρg|h depth, ρ density|depth', 'Upthrust|weight of the liquid pushed aside|Archimedes', 'Hydraulics|F₁ ÷ A₁ = F₂ ÷ A₂|'
      ],
      'Heat': [
        'Heat energy|Q = mcΔT|c specific heat capacity, ΔT temperature change|heat', 'Latent heat|Q = mL|melting or boiling, no temperature change|latent', 'Kelvin|K = °C + 273|', 'Expansion|ΔL = αLΔT|α expansion for each °C'
      ],
      'Gases': [
        'Boyle’s law|p₁V₁ = p₂V₂|same temperature|boyle', 'Charles’s law|V₁ ÷ T₁ = V₂ ÷ T₂|same pressure, T in kelvin|charles', 'Pressure law|p₁ ÷ T₁ = p₂ ÷ T₂|same volume, T in kelvin|gaylus', 'All together|p₁V₁ ÷ T₁ = p₂V₂ ÷ T₂|T in kelvin', 'Ideal gas|pV = nRT|R = 8.31 J/mol K'
      ],
      'Waves': [
        'Wave speed|v = f × λ|f frequency in Hz, λ wavelength in m|waves', 'Frequency and period|f = 1 ÷ T|T time for one wave|freq', 'Echo|distance = speed × time ÷ 2|there and back', 'Reflection|angle in = angle out|measured from the normal', 'Doppler, for light|Δλ ÷ λ = v ÷ c|v much less than c', 'Double slit|λ = ax ÷ D|a slit gap, x fringe gap, D distance to the screen', 'Grating|d sin θ = nλ|d slit gap'
      ],
      'Light and lenses': [
        'Snell’s law|n = sin i ÷ sin r|from air into the material', 'Refractive index|n = c ÷ v|c speed in air, v speed in the material', 'Critical angle|sin C = 1 ÷ n|', 'Lens|1/f = 1/u + 1/v|f focal length, u object, v image', 'Magnification|M = image height ÷ object height = v ÷ u|', 'Power of a lens|P = 1 ÷ f|f in metres, P in dioptres'
      ],
      'Circles and swinging': [
        'Speed in a circle|v = 2πr ÷ T|T time for one turn', 'Centripetal force|F = mv² ÷ r|towards the centre|centri', 'Centripetal acceleration|a = v² ÷ r|', 'Angular speed|ω = 2π ÷ T = v ÷ r|', 'Pendulum|T = 2π√(l ÷ g)|l length, small swings', 'Mass on a spring|T = 2π√(m ÷ k)|', 'Simple harmonic motion|a = −ω²x|x distance from the middle', 'Satellite|v = √(GM ÷ r)|r from the centre of the planet'
      ],
      'Atoms and quantum': [
        'Half-life|left = start × ½ⁿ|n half-lives gone by', 'Decay|N = N₀ × e^(−λt)|λ decay constant', 'Activity|A = λN|in becquerels', 'Decay constant|λ = 0.693 ÷ half-life|', 'Photon|E = h × f|h = 6.63 × 10⁻³⁴ J s|photon', 'Photon from its wavelength|E = hc ÷ λ|', 'Photoelectric effect|hf = Φ + greatest kinetic energy|Φ work function', 'de Broglie|λ = h ÷ mv|', 'Alpha decay|mass number − 4,  proton number − 2|', 'Beta minus decay|mass number the same,  proton number + 1|'
      ],
      'Stretching materials': [
        'Stress|stress = F ÷ A|in Pa', 'Strain|strain = extension ÷ length|no unit', 'Young modulus|E = stress ÷ strain = FL ÷ (Ae)|in Pa'
      ]
    }
  };
  var LIST = [];
  Object.keys(PAGES).forEach(function (tab) { Object.keys(PAGES[tab]).forEach(function (topic) { PAGES[tab][topic].forEach(function (r) { var c = r.split('|'); LIST.push({ tab: tab, topic: topic, name: c[0], law: c[1], where: c[2] || '', calc: c[3] || '' }); }); }); });
  F.LIST.forEach(function (c) { if (/^(Chemistry|Biology)$/.test(c.tab) && c.rule) LIST.push({ tab: c.tab, topic: c.tab, name: c.name, law: c.law, where: Object.keys(c.rule.w).map(function (l) { var w = c.rule.w[l]; return l + ' ' + w.label.charAt(0).toLowerCase() + w.label.slice(1) + (w.unit ? ' in ' + w.unit : ''); }).join(', '), calc: c.id }); });
  return { LIST: LIST };
})();
if (typeof module !== 'undefined') module.exports = IBoardSheet;
