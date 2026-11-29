import {
    AssetTypes,
    LayeredAssetTypes,
    SpecialLayeredAssetTypes,
    MakeupAssetTypes,
    AccessoryAssetTypes,
    LayeredClothingAssetOrder,
    accessoryRefinementTypes as fallbackRefinementTypes,
    accessoryRefinementLowerBounds as fallbackLowerBounds,
    accessoryRefinementUpperBounds as fallbackUpperBounds,
} from 'roavatar-renderer';

export const MAX_ACCESSORIES = 10;
export const MAX_LAYERED_CLOTHING = 10; // For some reason hair counts towards this limit, I assume thats just Roblox being stupid but idrk made it so it wouldnt show in advanced editor tho

const LAYERED_CLOTHING_TYPES = LayeredAssetTypes.filter(
    (name) =>
        !SpecialLayeredAssetTypes.includes(name) &&
        !MakeupAssetTypes.includes(name),
);

export const REFINEMENT_FIELDS = ['scale', 'position', 'rotation'];
export const AXES = ['X', 'Y', 'Z'];

export function getAssetTypeName(assetTypeId) {
    return AssetTypes[Number(assetTypeId)] || '';
}

export function isLayeredClothing(assetTypeId) {
    return LAYERED_CLOTHING_TYPES.includes(getAssetTypeName(assetTypeId));
}

export function isAccessory(assetTypeId) {
    return AccessoryAssetTypes.includes(getAssetTypeName(assetTypeId));
}

export function hasLayerOrder(assetTypeId) {
    return LayeredClothingAssetOrder[Number(assetTypeId)] !== undefined;
}

export function getRefinementTypes(rules) {
    return rules?.accessoryRefinementTypes || fallbackRefinementTypes;
}

export function canBeRefined(assetTypeId, rules) {
    return getRefinementTypes(rules).includes(Number(assetTypeId));
}

function getDefaultLayeredOrder(assetTypeId) {
    return LayeredClothingAssetOrder[Number(assetTypeId)] ?? 10;
}

export function getRefinementBounds(assetTypeId, rules) {
    const typeName = getAssetTypeName(assetTypeId);
    const lower =
        rules?.accessoryRefinementLowerBounds?.[typeName] ||
        fallbackLowerBounds[typeName];
    const upper =
        rules?.accessoryRefinementUpperBounds?.[typeName] ||
        fallbackUpperBounds[typeName];
    if (!lower || !upper) return null;

    const toXYZ = (bounds, field) => ({
        X: bounds[field][`x${field[0].toUpperCase()}${field.slice(1)}`],
        Y: bounds[field][`y${field[0].toUpperCase()}${field.slice(1)}`],
        Z: bounds[field][`z${field[0].toUpperCase()}${field.slice(1)}`],
    });

    const result = { lower: {}, upper: {} };
    for (const field of REFINEMENT_FIELDS) {
        result.lower[field] = toXYZ(lower, field);
        result.upper[field] = toXYZ(upper, field);
    }
    return result;
}

export function getDefaultCoord(field) {
    const value = field === 'scale' ? 1 : 0;
    return { X: value, Y: value, Z: value };
}

export function getLimits(assets) {
    let accessories = 0;
    let layered = 0;
    for (const asset of assets) {
        const typeId = asset.assetType?.id;
        if (isLayeredClothing(typeId)) layered++;
        else if (isAccessory(typeId)) accessories++;
    }
    return [
        { type: 'accessories', used: accessories, max: MAX_ACCESSORIES },
        { type: 'layered', used: layered, max: MAX_LAYERED_CLOTHING },
    ];
}

export function withLayeredMeta(assets) {
    return assets.map((asset) => {
        if (!hasLayerOrder(asset.assetType?.id)) return asset;
        if (asset.meta?.order !== undefined && asset.meta?.order !== null)
            return asset;
        return {
            ...asset,
            meta: {
                ...asset.meta,
                order: getDefaultLayeredOrder(asset.assetType.id),
            },
        };
    });
}

export function addAsset(assets, newAsset, rules) {
    const typeId = Number(newAsset.assetType.id);

    if (assets.some((asset) => asset.id === newAsset.id)) {
        return { error: 'alreadyWearing' };
    }

    const wearable = rules?.wearableAssetTypes?.find(
        (type) => type.id === typeId,
    );
    if (rules?.wearableAssetTypes && !wearable) {
        return { error: 'notWearable' };
    }

    const limits = getLimits(assets);
    if (isLayeredClothing(typeId)) {
        const layered = limits.find((limit) => limit.type === 'layered');
        if (layered.used >= layered.max) return { error: 'layeredLimit' };
    } else if (isAccessory(typeId)) {
        const accessories = limits.find(
            (limit) => limit.type === 'accessories',
        );
        if (accessories.used >= accessories.max)
            return { error: 'accessoryLimit' };
    }

    let list = withLayeredMeta(assets);
    let replaced = [];

    if (!isLayeredClothing(typeId) && !isAccessory(typeId)) {
        const max = wearable?.maxNumber ?? 1;
        const sameType = list.filter((asset) => asset.assetType?.id === typeId);
        if (sameType.length >= max) {
            const toRemove = sameType.slice(0, sameType.length - max + 1);
            replaced = toRemove;
            list = list.filter((asset) => !toRemove.includes(asset));
        }
    }

    const asset = {
        id: newAsset.id,
        name: newAsset.name,
        assetType: { id: typeId, name: getAssetTypeName(typeId) },
    };

    if (hasLayerOrder(typeId)) {
        const order = getDefaultLayeredOrder(typeId);
        if (
            list.some(
                (item) =>
                    item.meta?.order === order &&
                    hasLayerOrder(item.assetType?.id),
            )
        ) {
            list = list.map((item) =>
                hasLayerOrder(item.assetType?.id) && item.meta.order >= order
                    ? {
                          ...item,
                          meta: { ...item.meta, order: item.meta.order + 1 },
                      }
                    : item,
            );
        }
        asset.meta = { order };
    }

    return { assets: [asset, ...list], replaced };
}

export function removeAsset(assets, assetId) {
    return withLayeredMeta(assets.filter((asset) => asset.id !== assetId));
}

export function updateAssetMeta(assets, assetId, meta) {
    return assets.map((asset) =>
        asset.id === assetId
            ? { ...asset, meta: { ...asset.meta, ...meta } }
            : asset,
    );
}

export function getMaxOrder(assets, assetId) {
    let max = 0;
    for (const asset of assets) {
        if (!hasLayerOrder(asset.assetType?.id)) continue;
        const order = asset.meta?.order ?? 0;
        max = Math.max(max, order + (asset.id === assetId ? 0 : 1));
    }
    return max;
}

export function toWearingPayload(assets) {
    return assets.map((asset) => {
        const payload = { id: asset.id, assetType: asset.assetType };
        if (asset.meta) {
            const meta = { version: asset.meta.version ?? 1 };
            for (const key of ['order', 'puffiness', ...REFINEMENT_FIELDS]) {
                if (asset.meta[key] !== undefined && asset.meta[key] !== null)
                    meta[key] = asset.meta[key];
            }
            payload.meta = meta;
        }
        if (asset.currentVersionId)
            payload.currentVersionId = asset.currentVersionId;
        return payload;
    });
}
