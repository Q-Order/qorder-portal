import {
  ClipboardList,
  Heart,
  LayoutGrid,
  ShoppingCart,
  Tag,
  type IconComponent,
} from '../../ui/icons';
import { promotionsOff } from '../promotions/promotionsOff';
import { usePromotions } from '../promotions/usePromotions';

/*
 * Разделы кабинета — одни на все раскладки: колонку, рейку, строку под
 * шапкой, плавающую панель, док и колонку «разворота».
 */

export interface Section {
  key: string;
  path: string;
  icon: IconComponent;
}

/**
 * Разделы, за которыми приходят каждый раз: витрина, корзина, свои заявки
 * и избранное. Они стоят на виду — в колонке на мониторе и в нижнем меню
 * телефона.
 *
 * Хранится ключ, а не подпись: подпись зависит от языка, а список считается
 * один раз на модуле. Значок от языка не зависит и лежит рядом с путём:
 * раздел узнают по нему с одного взгляда, не перечитывая список.
 */
const MAIN_SECTIONS: Section[] = [
  { key: 'catalog', path: '/catalog', icon: LayoutGrid },
  { key: 'promotions', path: '/promotions', icon: Tag },
  { key: 'checkout', path: '/checkout', icon: ShoppingCart },
  { key: 'orders', path: '/orders', icon: ClipboardList },
  { key: 'favorites', path: '/favorites', icon: Heart },
];

/**
 * Главные разделы, которые стоит показать, число товаров со скидкой и новинок.
 *
 * «Акции и скидки» пропадают из меню, когда у магазина не включено ни одной
 * акции, — так обещает продавцу предпросмотр в его настройках. Пока ответ
 * не пришёл, раздел на месте: мигающее меню хуже лишнего пункта.
 *
 * «Новых поступлений» в меню нет: это отбор «Новинка» внутри каталога (решение владельца 2026-11-17).
 */
export function useMainSections(enabled: boolean): { sections: Section[]; deals: number } {
  const promotions = usePromotions(enabled);
  const data = promotions.data?.status === 200 ? promotions.data.data : undefined;
  const hidden = data !== undefined && promotionsOff(data);
  const shown = hidden ? MAIN_SECTIONS.filter((section) => section.path !== '/promotions') : MAIN_SECTIONS;
  return {
    sections: shown,
    deals: data?.dealCount ?? 0,
  };
}
