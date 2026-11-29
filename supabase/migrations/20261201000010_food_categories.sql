-- Categorías de alimentos y ampliación del catálogo base con alimentos comunes en España.
--
-- Valores por 100 g de porción comestible tomados de USDA FoodData Central (SR Legacy);
-- entre corchetes, el número FDC/NDB de referencia. El nombre indica si es en crudo o cocido.
-- No duplica: solo inserta si no existe ya un alimento base con el mismo nombre.

-- 1. Categoría --------------------------------------------------------------
alter table public.foods
  add column category text not null default 'other'
  check (category in ('protein', 'carbs_legumes', 'vegetables', 'fruits', 'dairy', 'fats', 'other'));

comment on column public.foods.category is
  'Categoría para el filtro del buscador: protein, carbs_legumes, vegetables, fruits, dairy, fats, other.';

create index foods_base_category_idx on public.foods (category) where owner_id is null;

-- El catálogo base es legible sin sesión (migración 0009): también su categoría.
grant select (category) on public.foods to anon;

-- 2. Categoría de los alimentos base existentes (0003) -----------------------
update public.foods set category = 'protein' where owner_id is null and name in (
  'Pechuga de pollo', 'Pavo (pechuga)', 'Ternera magra', 'Lomo de cerdo', 'Salmón', 'Merluza',
  'Atún al natural (lata)', 'Gambas', 'Huevo', 'Clara de huevo', 'Jamón serrano', 'Fiambre de pavo',
  'Proteína whey (polvo)');
update public.foods set category = 'dairy' where owner_id is null and name in (
  'Yogur griego natural', 'Queso fresco batido 0%', 'Leche semidesnatada', 'Queso curado');
update public.foods set category = 'carbs_legumes' where owner_id is null and name in (
  'Arroz blanco cocido', 'Arroz integral cocido', 'Pasta cocida', 'Patata cocida', 'Boniato asado',
  'Avena', 'Pan blanco', 'Pan integral', 'Lentejas cocidas', 'Garbanzos cocidos');
update public.foods set category = 'fruits' where owner_id is null and name in (
  'Plátano', 'Manzana', 'Naranja', 'Fresas', 'Arándanos');
update public.foods set category = 'vegetables' where owner_id is null and name in (
  'Tomate', 'Brócoli', 'Lechuga', 'Calabacín', 'Espinacas');
update public.foods set category = 'fats' where owner_id is null and name in (
  'Aceite de oliva', 'Aguacate', 'Almendras', 'Nueces', 'Crema de cacahuete');
-- Chocolate negro, cerveza y vino quedan en 'other' (valor por defecto).

-- 3. Nuevos alimentos base ---------------------------------------------------
insert into public.foods (name, kcal, protein, carbs, fat, source, category)
select v.name, v.kcal, v.protein, v.carbs, v.fat, 'usda', v.category
from (values
  -- Proteínas (10)
  ('Muslo de pollo sin piel (crudo)',           121, 19.7,  0,    4.1,  'protein'),       -- [05096]
  ('Carne picada de ternera 10% grasa (cruda)', 176, 20,    0,   10,    'protein'),       -- [23562]
  ('Solomillo de cerdo (crudo)',                109, 21,    0,    2.2,  'protein'),       -- [10060]
  ('Bacalao fresco (crudo)',                     82, 17.8,  0,    0.7,  'protein'),       -- [15015]
  ('Atún fresco (crudo)',                       109, 24.4,  0,    0.5,  'protein'),       -- [15127]
  ('Caballa (cruda)',                           205, 18.6,  0,   13.9,  'protein'),       -- [15046]
  ('Lubina (cruda)',                             97, 18.4,  0,    2,    'protein'),       -- [15091]
  ('Calamar (crudo)',                            92, 15.6,  3.1,  1.4,  'protein'),       -- [15175]
  ('Mejillones (crudos)',                        86, 11.9,  3.7,  2.2,  'protein'),       -- [15164]
  ('Sardinas en aceite, escurridas (lata)',     208, 24.6,  0,   11.5,  'protein'),       -- [15088]
  -- Carbohidratos y legumbres (20)
  ('Arroz blanco (crudo)',                      365, 7.1,  80,    0.7,  'carbs_legumes'), -- [20044]
  ('Arroz integral (crudo)',                    370, 7.9,  77.2,  2.9,  'carbs_legumes'), -- [20036]
  ('Pasta (cruda)',                             371, 13,   74.7,  1.5,  'carbs_legumes'), -- [20120]
  ('Patata (cruda)',                             77, 2.1,  17.5,  0.1,  'carbs_legumes'), -- [11352]
  ('Patata asada con piel',                      93, 2.5,  21.2,  0.1,  'carbs_legumes'), -- [11674]
  ('Boniato (crudo)',                            86, 1.6,  20.1,  0.1,  'carbs_legumes'), -- [11507]
  ('Quinoa (cruda)',                            368, 14.1, 64.2,  6.1,  'carbs_legumes'), -- [20035]
  ('Quinoa cocida',                             120, 4.4,  21.3,  1.9,  'carbs_legumes'), -- [20137]
  ('Cuscús (crudo)',                            376, 12.8, 77.4,  0.6,  'carbs_legumes'), -- [20028]
  ('Cuscús cocido',                             112, 3.8,  23.2,  0.2,  'carbs_legumes'), -- [20029]
  ('Harina de trigo',                           364, 10.3, 76.3,  1,    'carbs_legumes'), -- [20081]
  ('Pan de centeno',                            259, 8.5,  48.3,  3.3,  'carbs_legumes'), -- [18060]
  ('Tortitas de arroz integral',                387, 8.2,  81.5,  2.8,  'carbs_legumes'), -- [19051]
  ('Copos de maíz (cereales)',                  357, 7.5,  84.1,  0.4,  'carbs_legumes'), -- [08020]
  ('Lentejas (crudas)',                         352, 24.6, 63.4,  1.1,  'carbs_legumes'), -- [16069]
  ('Garbanzos (crudos)',                        378, 20.5, 63,    6,    'carbs_legumes'), -- [16056]
  ('Alubias blancas (crudas)',                  333, 23.4, 60.3,  0.9,  'carbs_legumes'), -- [16049]
  ('Alubias blancas cocidas',                   139, 9.7,  25.1,  0.4,  'carbs_legumes'), -- [16050]
  ('Alubias rojas cocidas',                     127, 8.7,  22.8,  0.5,  'carbs_legumes'), -- [16033]
  ('Alubias pintas cocidas',                    143, 9,    26.2,  0.7,  'carbs_legumes'), -- [16043]
  -- Vegetales (20)
  ('Cebolla (cruda)',                            40, 1.1,  9.3,   0.1,  'vegetables'),    -- [11282]
  ('Pimiento rojo (crudo)',                      31, 1,    6,     0.3,  'vegetables'),    -- [11821]
  ('Pimiento verde (crudo)',                     20, 0.9,  4.6,   0.2,  'vegetables'),    -- [11333]
  ('Zanahoria (cruda)',                          41, 0.9,  9.6,   0.2,  'vegetables'),    -- [11124]
  ('Pepino (crudo)',                             15, 0.7,  3.6,   0.1,  'vegetables'),    -- [11205]
  ('Berenjena (cruda)',                          25, 1,    5.9,   0.2,  'vegetables'),    -- [11209]
  ('Judías verdes (crudas)',                     31, 1.8,  7,     0.2,  'vegetables'),    -- [11052]
  ('Judías verdes cocidas',                      35, 1.9,  7.9,   0.3,  'vegetables'),    -- [11061]
  ('Coliflor (cruda)',                           25, 1.9,  5,     0.3,  'vegetables'),    -- [11135]
  ('Champiñones (crudos)',                       22, 3.1,  3.3,   0.3,  'vegetables'),    -- [11260]
  ('Espárragos verdes (crudos)',                 20, 2.2,  3.9,   0.1,  'vegetables'),    -- [11011]
  ('Alcachofa cocida',                           53, 2.9,  12,    0.3,  'vegetables'),    -- [11008]
  ('Puerro (crudo)',                             61, 1.5,  14.2,  0.3,  'vegetables'),    -- [11246]
  ('Ajo (crudo)',                               149, 6.4,  33.1,  0.5,  'vegetables'),    -- [11215]
  ('Calabaza (cruda)',                           26, 1,    6.5,   0.1,  'vegetables'),    -- [11422]
  ('Repollo (crudo)',                            25, 1.3,  5.8,   0.1,  'vegetables'),    -- [11109]
  ('Rúcula (cruda)',                             25, 2.6,  3.7,   0.7,  'vegetables'),    -- [11959]
  ('Apio (crudo)',                               16, 0.7,  3,     0.2,  'vegetables'),    -- [11143]
  ('Remolacha cocida',                           44, 1.7,  10,    0.2,  'vegetables'),    -- [11081]
  ('Guisantes cocidos',                          78, 5.2,  14.3,  0.3,  'vegetables')     -- [11313]
) as v(name, kcal, protein, carbs, fat, category)
where not exists (
  select 1 from public.foods f where f.owner_id is null and lower(f.name) = lower(v.name)
);
