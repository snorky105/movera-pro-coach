-- Annulla 20261218200000_food_catalog.sql. I piani già scritti restano: i valori sono copiati nelle voci.
delete from public.foods where created_by is null and source = 'usda';
