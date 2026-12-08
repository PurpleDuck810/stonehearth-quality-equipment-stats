local rng = _radiant.math.get_default_rng()
local qes_lib = require 'quality_equipment_stats.lib.quality_stats_lib'

local QesCombatService = class()

local BASIC_SIEGE_DAMAGE = 0.4

local function get_effective_weapon_quality(attacker, weapon)
   local quality = qes_lib.get_item_quality(weapon)
   if attacker and attacker:is_valid() and attacker:get_component('stonehearth:siege_weapon') then
      local siege_quality = qes_lib.get_item_quality(attacker)
      if siege_quality > quality then
         quality = siege_quality
      end
   end
   return quality
end

function QesCombatService:_calculate_damage(attacker, target, attack_info, base_damage_name)
   local weapon = stonehearth.combat:get_main_weapon(attacker)

   if not weapon or not weapon:is_valid() then
      return 0
   end

   local weapon_data = radiant.entities.get_entity_data(weapon, 'stonehearth:combat:weapon_data')
   if not weapon_data then
      return 0
   end

   local base_damage = weapon_data[base_damage_name]
   if not base_damage then
      return 0
   end

   local quality = get_effective_weapon_quality(attacker, weapon)
   base_damage = qes_lib.scale_stat(base_damage, quality)

   local total_damage = base_damage
   local attributes_component = attacker:get_component('stonehearth:attributes')
   if not attributes_component then
      return total_damage
   end

   local additive_dmg_modifier = attributes_component:get_attribute('additive_dmg_modifier', 0)
   local multiplicative_dmg_modifier = attributes_component:get_attribute('multiplicative_dmg_modifier')
   local muscle = attributes_component:get_attribute('muscle')

   -- 兼容 ACE 的 weapon_data.muscle_multiplier 逻辑（原版为 nil，默认正常生效）
   if muscle and weapon_data.muscle_multiplier ~= 0 then
      local muscle_dmg_modifier = muscle * stonehearth.constants.attribute_effects.MUSCLE_MELEE_MULTIPLIER
      muscle_dmg_modifier = muscle_dmg_modifier + stonehearth.constants.attribute_effects.MUSCLE_MELEE_MULTIPLIER_BASE
      if weapon_data.muscle_multiplier then
         muscle_dmg_modifier = muscle_dmg_modifier * weapon_data.muscle_multiplier
      end
      additive_dmg_modifier = additive_dmg_modifier + muscle_dmg_modifier
   end

   if multiplicative_dmg_modifier then
      local dmg_to_add = base_damage * multiplicative_dmg_modifier
      total_damage = dmg_to_add + total_damage
   end
   if additive_dmg_modifier then
      total_damage = total_damage + additive_dmg_modifier
   end

   if attack_info and attack_info.damage_multiplier then
      total_damage = total_damage * attack_info.damage_multiplier
   end

   local total_armor = self:calculate_total_armor(target)

   local multiplicative_target_armor_modifier = attributes_component:get_attribute('multiplicative_target_armor_modifier', 1)
   local additive_target_armor_modifier = attributes_component:get_attribute('additive_target_armor_modifier', 0)

   if attack_info and attack_info.target_armor_multiplier then
      multiplicative_target_armor_modifier = multiplicative_target_armor_modifier * attack_info.target_armor_multiplier
   end

   total_armor = total_armor * multiplicative_target_armor_modifier + additive_target_armor_modifier

   local damage = total_damage - total_armor

   -- 兼容 ACE 的受击伤害修正属性（原版无此属性时返回 1 和 0，无副作用）
   local target_attributes_component = target and target:is_valid() and target:get_component('stonehearth:attributes')
   if target_attributes_component then
      local multiplicative_dmg_received_modifier = target_attributes_component:get_attribute('multiplicative_dmg_received_modifier', 1)
      local additive_dmg_received_modifier = target_attributes_component:get_attribute('additive_dmg_received_modifier', 0)
      damage = damage * multiplicative_dmg_received_modifier + additive_dmg_received_modifier
   end

   -- 兼容 ACE 对攻城目标的伤害减免规则
   if target and target:is_valid() and self:is_killable_target_of_type(target, 'siege') then
      local ec = attacker:get_component('stonehearth:equipment')
      if ec and ec:has_item_type('stonehearth_ace:abilities:basic_door_breaker_abilities') then
         damage = math.max(1, damage * BASIC_SIEGE_DAMAGE)
      end
   end

   if attack_info and attack_info.minimum_damage and damage <= attack_info.minimum_damage then
      damage = attack_info.minimum_damage
   elseif damage < 1 then
      damage = rng:get_int(0, 1)
   else
      damage = radiant.math.round(damage)
   end

   return damage
end

function QesCombatService:calculate_total_armor(entity)
   local equipment_component = entity and entity:is_valid() and entity:get_component('stonehearth:equipment')
   local total_armor = 0

   if equipment_component then
      local items = equipment_component:get_all_items()

      for _, item in pairs(items) do
         if item and item:is_valid() then
            local item_armor = radiant.entities.get_entity_data(item, 'stonehearth:combat:armor_data')
            if item_armor and item_armor.base_damage_reduction then
               local quality = qes_lib.get_item_quality(item)
               local armor_value = qes_lib.scale_stat(item_armor.base_damage_reduction, quality)
               total_armor = total_armor + armor_value
            end
         end
      end
   end

   local attributes_component = entity and entity:is_valid() and entity:get_component('stonehearth:attributes')
   if attributes_component then
      local additive_armor_modifier = attributes_component:get_attribute('additive_armor_modifier', 0)
      local multiplicative_armor_modifier = attributes_component:get_attribute('multiplicative_armor_modifier', 1)
      total_armor = radiant.math.round((total_armor + additive_armor_modifier) * multiplicative_armor_modifier)
      if total_armor < 0 then
         total_armor = 0
      end
   end

   return total_armor
end

function QesCombatService:calculate_healing(healer, target, heal_info)
   local weapon = stonehearth.combat:get_main_weapon(healer)
   if not weapon or not weapon:is_valid() then
      return 0
   end

   local weapon_data = radiant.entities.get_entity_data(weapon, 'stonehearth:combat:healing_data')
   if not weapon_data or not weapon_data.base_healing then
      return 0
   end

   local quality = qes_lib.get_item_quality(weapon)
   local base_healing = qes_lib.scale_stat(weapon_data.base_healing, quality)

   local total_healing = base_healing
   local attributes_component = healer:get_component('stonehearth:attributes')
   if attributes_component then
      local additive_heal_modifier = attributes_component:get_attribute('additive_heal_modifier', 0)
      local multiplicative_heal_modifier = attributes_component:get_attribute('multiplicative_heal_modifier')
      local compassion = attributes_component:get_attribute('compassion')

      if compassion then
         local compassion_heal_modifier = compassion * stonehearth.constants.attribute_effects.COMPASSION_HEAL_MULTIPLIER
         additive_heal_modifier = additive_heal_modifier + compassion_heal_modifier
      end

      if multiplicative_heal_modifier then
         local healing_to_add = base_healing * multiplicative_heal_modifier
         total_healing = healing_to_add + total_healing
      end
      if additive_heal_modifier then
         total_healing = total_healing + additive_heal_modifier
      end

      if heal_info and heal_info.bonus_healing_multiplier then
         local healing_to_add = base_healing * heal_info.bonus_healing_multiplier
         total_healing = healing_to_add + total_healing
      end

      total_healing = radiant.math.round(total_healing)
   end

   -- 兼容 ACE 的受治疗量修正属性（原版无此属性时均为 nil，不改变结果）
   local target_attributes_component = target and target:is_valid() and target:get_component('stonehearth:attributes')
   if target_attributes_component then
      local additive_heal_received = target_attributes_component:get_attribute('additive_heal_received_modifier')
      local multiplicative_heal_received = target_attributes_component:get_attribute('multiplicative_heal_received_modifier')

      if multiplicative_heal_received then
         total_healing = total_healing + total_healing * multiplicative_heal_received
      end
      if additive_heal_received then
         total_healing = total_healing + additive_heal_received
      end

      if multiplicative_heal_received or additive_heal_received then
         total_healing = radiant.math.round(total_healing)
      end
   end

   return total_healing
end

return QesCombatService
