import { q } from "./db";
import type { Card } from "@/components/service";

export const categories = () => q("select * from categories where visible order by sort, name");
export const cards = () => q<Card & any>(`select s.*, c.slug as category_slug, c.name as category, c.trade,
  exists(select 1 from service_options o where o.service_id=s.id) as has_options
  from services s join categories c on c.id=s.category_id where s.active and c.visible order by c.sort, s.sort, s.name`);
export const areas = () => q("select id, name, city, pincodes from areas where active order by id");
