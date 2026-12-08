local quality_stats_lib = {}

local DEFAULT_EXPONENT = 0.5
local DEFAULT_MIN_BONUS = 1

local function get_config()
   local constants = stonehearth and stonehearth.constants
   local cfg = constants and constants.quality_equipment_stats
   if type(cfg) == 'table' then
      return cfg
   end
   return {}
end

function quality_stats_lib.get_item_quality(entity)
   if not entity or not entity:is_valid() then
      return 1
   end

   local iq_comp = entity:get_component('stonehearth:item_quality')
   if not iq_comp then
      return 1
   end

   if iq_comp.is_initialized and not iq_comp:is_initialized() then
      return 1
   end

   local ok, quality = pcall(function()
      return iq_comp:get_quality()
   end)
   if not ok or type(quality) ~= 'number' or quality < 1 then
      return 1
   end

   return quality
end

function quality_stats_lib.get_stat_multiplier(quality)
   if type(quality) ~= 'number' or quality <= 1 then
      return 1
   end

   local cfg = get_config()
   local custom = cfg.custom_multipliers
   if type(custom) == 'table' and #custom > 0 then
      local c_idx = math.floor(quality)
      if c_idx > #custom then
         c_idx = #custom
      end
      local custom_mult = custom[c_idx]
      if type(custom_mult) == 'number' and custom_mult > 0 then
         return custom_mult
      end
      return 1
   end

   local iq_constants = stonehearth and stonehearth.constants and stonehearth.constants.item_quality
   local bonuses = iq_constants and iq_constants.bonuses and iq_constants.bonuses.net_worth
   if type(bonuses) ~= 'table' or #bonuses == 0 then
      return 1
   end

   local idx = math.floor(quality)
   if idx > #bonuses then
      idx = #bonuses
   end

   local net_worth_bonus = bonuses[idx]
   if type(net_worth_bonus) ~= 'number' or net_worth_bonus <= 0 then
      return 1
   end

   local exponent = type(cfg.net_worth_exponent) == 'number' and cfg.net_worth_exponent or DEFAULT_EXPONENT
   if exponent <= 0 then
      return 1
   end

   local value_multiplier = 1 + net_worth_bonus
   return value_multiplier ^ exponent
end

function quality_stats_lib.scale_stat(base_value, quality)
   if type(base_value) ~= 'number' or base_value <= 0 then
      return base_value
   end

   if type(quality) ~= 'number' or quality <= 1 then
      return base_value
   end

   local mult = quality_stats_lib.get_stat_multiplier(quality)
   if mult <= 1 then
      return base_value
   end

   local scaled = radiant.math.round(base_value * mult)
   local cfg = get_config()
   local min_bonus = type(cfg.min_bonus_on_higher_quality) == 'number' and cfg.min_bonus_on_higher_quality or DEFAULT_MIN_BONUS
   if min_bonus > 0 and scaled < base_value + min_bonus then
      scaled = base_value + min_bonus
   end

   return scaled
end

function quality_stats_lib.scale_float(base_value, quality)
   if type(base_value) ~= 'number' or base_value <= 0 then
      return base_value
   end

   if type(quality) ~= 'number' or quality <= 1 then
      return base_value
   end

   return base_value * quality_stats_lib.get_stat_multiplier(quality)
end

function quality_stats_lib.has_combat_stats(entity)
   if not entity or not entity:is_valid() then
      return false
   end

   local weapon_data = radiant.entities.get_entity_data(entity, 'stonehearth:combat:weapon_data', false)
   if weapon_data and (weapon_data.base_damage or weapon_data.base_ranged_damage) then
      return true
   end

   local armor_data = radiant.entities.get_entity_data(entity, 'stonehearth:combat:armor_data', false)
   if armor_data and armor_data.base_damage_reduction then
      return true
   end

   local healing_data = radiant.entities.get_entity_data(entity, 'stonehearth:combat:healing_data', false)
   if healing_data and healing_data.base_healing then
      return true
   end

   return false
end

return quality_stats_lib
