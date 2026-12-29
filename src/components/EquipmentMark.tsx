import {
    Box,
    CircleDot,
    Cog,
    Crosshair,
    Package,
    Radar,
    Shield,
    Utensils,
} from 'lucide-react';

const COLORS = {
    mainGun: '#c64740',
    highAngleGun: '#46945f',
    secondaryGun: '#cf9322',
    torpedo: '#4282bd',
    fighter: '#46945f',
    bomber: '#c64740',
    attacker: '#3f7fbe',
    recon: '#cc9528',
    seaplane: '#5aa166',
    landAttacker: '#357d52',
    machineGun: '#46945f',
    radar: '#d17a2e',
    asw: '#4c96c2',
    shell: '#46945f',
    director: '#b58632',
    engine: '#cf8532',
    landingCraft: '#678a4a',
    bulge: '#7a67a3',
    drum: '#667788',
    ration: '#96734e',
} as const;

function GunSvg({ color }: { color: string }) {
    return (
        <svg aria-hidden="true" viewBox="0 0 22 22" className="mark">
            <path
                fill={color}
                d="M1 16h17v3H1zM2 15l1-6 4-2h5l3 3 1 5zM11 6l9-5 1 2-8 5zm4 3 6-3 1 2-6 3z"
            />
        </svg>
    );
}

function MachineGunSvg({ color }: { color: string }) {
    return (
        <svg aria-hidden="true" viewBox="0 0 22 22" className="mark">
            <path
                fill={color}
                d="M2 17.5h14v2H2zM5.5 17.5 7.5 13h3l2 4.5zM4 12.5 8.5 8l4 4-3 2.5-4-.5zM8 8.2 17.5 1.2l1.1 1.5-9.5 7zM10.1 11l9.5-7 1.1 1.5-9.5 7z"
            />
        </svg>
    );
}

function PlaneSvg({ color }: { color: string }) {
    return (
        <svg aria-hidden="true" viewBox="0 0 22 22" className="mark">
            <path
                fill={color}
                transform="rotate(40 11 11)"
                d="M10 2q1-3 2 0l1 5 8 4v2l-8-2-1 6 3 2v1H7v-1l3-2-1-6-8 2v-2l8-4z"
            />
        </svg>
    );
}

function TorpedoSvg({ color }: { color: string }) {
    return (
        <svg aria-hidden="true" viewBox="0 0 22 22" className="mark">
            <path
                fill={color}
                d="M2 17 15 4q3-3 6-3 0 3-3 6L5 20H1zm0-4 4 4-4 1zm4 5 3 3H4z"
            />
        </svg>
    );
}

function ShellSvg({ color }: { color: string }) {
    return (
        <svg aria-hidden="true" viewBox="0 0 22 22" className="mark">
            <path
                fill={color}
                d="M11 2c3 3 5 6.5 5 10v4H6v-4c0-3.5 2-7 5-10zM6 17h10v2.5H6z"
            />
        </svg>
    );
}

/**
 * マスタのカテゴリ ID（`m_cat_*`）または要求カテゴリグループ ID（`m_rcg_*`）に対応する装飾用アイコン（`aria-hidden="true"`）を返す。
 * 未対応 ID やユーザー定義カテゴリ ID は汎用アイコンへフォールバックする。
 * `name` に `'高角砲'` を含む主砲・副砲は高角砲の色で描画する。
 */
export function EquipmentMark({
    category,
    name = '',
}: {
    category: string;
    name?: string;
}) {
    const isHighAngle = name.includes('高角砲');

    if (
        category === 'm_cat_small_caliber_main_gun' ||
        category === 'm_cat_medium_caliber_main_gun' ||
        category === 'm_cat_large_caliber_main_gun'
    ) {
        return (
            <GunSvg
                color={isHighAngle ? COLORS.highAngleGun : COLORS.mainGun}
            />
        );
    }

    if (category === 'm_cat_secondary_gun') {
        return (
            <GunSvg
                color={isHighAngle ? COLORS.highAngleGun : COLORS.secondaryGun}
            />
        );
    }

    if (category === 'm_cat_torpedo') {
        return <TorpedoSvg color={COLORS.torpedo} />;
    }

    if (
        category === 'm_cat_carrier_fighter' ||
        category === 'm_cat_interceptor' ||
        category === 'm_cat_army_fighter'
    ) {
        return <PlaneSvg color={COLORS.fighter} />;
    }

    if (category === 'm_cat_carrier_bomber') {
        return <PlaneSvg color={COLORS.bomber} />;
    }

    if (category === 'm_cat_carrier_attacker') {
        return <PlaneSvg color={COLORS.attacker} />;
    }

    if (category === 'm_cat_carrier_recon') {
        return <PlaneSvg color={COLORS.recon} />;
    }

    if (
        category === 'm_cat_seaplane_recon' ||
        category === 'm_cat_multirole_seaplane_bomber'
    ) {
        return <PlaneSvg color={COLORS.seaplane} />;
    }

    if (category === 'm_cat_land_attacker') {
        return <PlaneSvg color={COLORS.landAttacker} />;
    }

    if (category === 'm_cat_anti_air_machine_gun') {
        return <MachineGunSvg color={COLORS.machineGun} />;
    }

    if (
        category === 'm_cat_small_radar' ||
        category === 'm_cat_large_radar' ||
        category === 'm_rcg_radar'
    ) {
        return (
            <Radar
                className="mark"
                aria-hidden="true"
                style={{ color: COLORS.radar }}
            />
        );
    }

    if (category === 'm_cat_sonar') {
        return (
            <Radar
                className="mark"
                aria-hidden="true"
                style={{ color: COLORS.asw }}
            />
        );
    }

    if (
        category === 'm_cat_depth_charge' ||
        category === 'm_cat_depth_charge_projector' ||
        category === 'm_cat_depth_charge_projector_b' ||
        category === 'm_rcg_depth_charge'
    ) {
        return (
            <CircleDot
                className="mark"
                aria-hidden="true"
                style={{ color: COLORS.asw }}
            />
        );
    }

    if (category === 'm_cat_anti_air_shell') {
        return <ShellSvg color={COLORS.shell} />;
    }

    if (category === 'm_cat_anti_air_director') {
        return (
            <Crosshair
                className="mark"
                aria-hidden="true"
                style={{ color: COLORS.director }}
            />
        );
    }

    if (category === 'm_cat_engine_boost') {
        return (
            <Cog
                className="mark"
                aria-hidden="true"
                style={{ color: COLORS.engine }}
            />
        );
    }

    if (category === 'm_cat_landing_craft') {
        return (
            <Box
                className="mark"
                aria-hidden="true"
                style={{ color: COLORS.landingCraft }}
            />
        );
    }

    if (
        category === 'm_cat_bulge_medium' ||
        category === 'm_cat_bulge_large' ||
        category === 'm_rcg_bulge'
    ) {
        return (
            <Shield
                className="mark"
                aria-hidden="true"
                style={{ color: COLORS.bulge }}
            />
        );
    }

    if (category === 'm_cat_simple_transport_material') {
        return (
            <Package
                className="mark"
                aria-hidden="true"
                style={{ color: COLORS.drum }}
            />
        );
    }

    if (category === 'm_cat_combat_ration') {
        return (
            <Utensils
                className="mark"
                aria-hidden="true"
                style={{ color: COLORS.ration }}
            />
        );
    }

    return <Box className="mark" aria-hidden="true" />;
}
