(function() {
   var DEFAULT_EXPONENT = 0.5;
   var DEFAULT_MIN_BONUS = 1;

   function toFiniteNumber(val) {
      if (typeof val === 'number') {
         return isFinite(val) ? val : NaN;
      }
      if (typeof val === 'string' && val !== '') {
         var parsed = Number(val);
         return isFinite(parsed) ? parsed : NaN;
      }
      return NaN;
   }

   function getConfig() {
      if (typeof App !== 'undefined' && App.constants && App.constants.quality_equipment_stats) {
         return App.constants.quality_equipment_stats;
      }
      return {};
   }

   function getStatMultiplier(quality) {
      var q = toFiniteNumber(quality);
      if (isNaN(q) || q <= 1) {
         return 1;
      }

      var cfg = getConfig();
      var custom = cfg.custom_multipliers;
      if (custom && custom.length > 0) {
         var cIdx = Math.floor(q) - 1;
         if (cIdx < 0) {
            return 1;
         }
         if (cIdx >= custom.length) {
            cIdx = custom.length - 1;
         }
         var customMult = toFiniteNumber(custom[cIdx]);
         return !isNaN(customMult) && customMult > 0 ? customMult : 1;
      }

      var iq = typeof App !== 'undefined' && App.constants && App.constants.item_quality;
      var bonuses = iq && iq.bonuses && iq.bonuses.net_worth;
      if (!bonuses || !bonuses.length) {
         return 1;
      }

      var idx = Math.floor(q) - 1;
      if (idx < 0) {
         return 1;
      }
      if (idx >= bonuses.length) {
         idx = bonuses.length - 1;
      }

      var netWorthBonus = toFiniteNumber(bonuses[idx]);
      if (isNaN(netWorthBonus) || netWorthBonus <= 0) {
         return 1;
      }

      var expVal = toFiniteNumber(cfg.net_worth_exponent);
      var exponent = !isNaN(expVal) ? expVal : DEFAULT_EXPONENT;
      if (exponent <= 0) {
         return 1;
      }

      return Math.pow(1 + netWorthBonus, exponent);
   }

   function scaleStat(baseValue, quality) {
      var base = toFiniteNumber(baseValue);
      var q = toFiniteNumber(quality);
      if (isNaN(base) || base <= 0) {
         return baseValue;
      }
      if (isNaN(q) || q <= 1) {
         return base;
      }

      var mult = getStatMultiplier(q);
      if (mult <= 1) {
         return base;
      }

      var scaled = Math.floor(base * mult + 0.5);
      var cfg = getConfig();
      var minBonusVal = toFiniteNumber(cfg.min_bonus_on_higher_quality);
      var minBonus = !isNaN(minBonusVal) ? minBonusVal : DEFAULT_MIN_BONUS;
      if (minBonus > 0 && scaled < base + minBonus) {
         scaled = base + minBonus;
      }

      return scaled;
   }

   function scaleFloat(baseValue, quality) {
      var base = toFiniteNumber(baseValue);
      var q = toFiniteNumber(quality);
      if (isNaN(base) || base <= 0) {
         return baseValue;
      }
      if (isNaN(q) || q <= 1) {
         return base;
      }
      return base * getStatMultiplier(q);
   }

   function normalizeHeaderText(str) {
      if (!str) {
         return '';
      }
      var text = String(str);
      if (text.indexOf('<') !== -1 || text.indexOf('&') !== -1) {
         text = $('<span>').html(text).text();
      }
      return text.replace(/\u00a0/g, ' ').replace(/^\s+|\s+$/g, '');
   }

   function getHealingLabel() {
      var translated = i18n.t('quality_equipment_stats:ui.tooltip_combat_base_healing');
      if (!translated || translated === 'quality_equipment_stats:ui.tooltip_combat_base_healing' || translated === 'ui.tooltip_combat_base_healing') {
         return 'Healing: ';
      }
      return translated;
   }

   function extractEntityQuality(entity) {
      if (!entity) {
         return 1;
      }
      var q = entity['stonehearth:item_quality'] && entity['stonehearth:item_quality'].quality;
      if (!q && entity['stonehearth:iconic_form'] && entity['stonehearth:iconic_form'].root_entity) {
         var root = entity['stonehearth:iconic_form'].root_entity;
         q = root['stonehearth:item_quality'] && root['stonehearth:item_quality'].quality;
      }
      if (!q && typeof entity.get === 'function') {
         q = entity.get('stonehearth:item_quality.quality') ||
             entity.get('stonehearth:iconic_form.root_entity.stonehearth:item_quality.quality');
      }
      var num = toFiniteNumber(q);
      return !isNaN(num) && num >= 1 ? num : 1;
   }

   window.QualityEquipmentStats = {
      getStatMultiplier: getStatMultiplier,
      scaleStat: scaleStat,
      scaleFloat: scaleFloat
   };

   function patchAceTooltips() {
      if (!App.guiHelper || !App.guiHelper.createUriTooltip || App.guiHelper._qesPatched) {
         return false;
      }

      App.guiHelper._qesPatched = true;

      // 增强 ACE 的 getTooltipOptions，使其在选中地面上的缩略(iconic)装备时也能正确读取品质
      if (typeof App.guiHelper.getTooltipOptions === 'function') {
         var origGetTooltipOptions = App.guiHelper.getTooltipOptions;
         App.guiHelper.getTooltipOptions = function(entity) {
            var opts = origGetTooltipOptions.call(this, entity);
            var q = extractEntityQuality(entity);
            if (q > 1) {
               if (!opts) {
                  opts = {
                     self: entity,
                     allowUntranslated: false,
                     item_quality: q,
                     useItemQuality: true
                  };
               } else if (!opts.item_quality || toFiniteNumber(opts.item_quality) <= 1) {
                  opts.item_quality = q;
                  opts.useItemQuality = true;
               }
            }
            return opts;
         };
      }

      var origCreateUriTooltip = App.guiHelper.createUriTooltip;

      App.guiHelper.createUriTooltip = function(uri, options) {
         var html = origCreateUriTooltip.call(this, uri, options);
         if (!html || !App.catalog) {
            return html;
         }

         var catalogData = App.catalog.getCatalogData(uri);
         if (catalogData && !catalogData.combat_damage && !catalogData.combat_armor && !catalogData.combat_healing && catalogData.root_entity_uri) {
            catalogData = App.catalog.getCatalogData(catalogData.root_entity_uri) || catalogData;
         }
         if (!catalogData) {
            return html;
         }

         var hasCombat = Boolean(catalogData.combat_damage || catalogData.combat_armor || catalogData.combat_healing);
         if (!hasCombat) {
            return html;
         }

         var rawQuality = (options && options.item_quality) || (options && options.self && extractEntityQuality(options.self)) || 1;
         var itemQuality = toFiniteNumber(rawQuality);
         if (isNaN(itemQuality) || itemQuality < 1) {
            itemQuality = 1;
         }

         if (itemQuality <= 1 && !catalogData.combat_healing) {
            return html;
         }

         var $container = $('<div>').html(html);
         var $details = $container.find('.details').first();

         var dmgHeader = normalizeHeaderText(i18n.t('stonehearth:ui.game.entities.tooltip_combat_base_damage'));
         var defHeader = normalizeHeaderText(i18n.t('stonehearth:ui.game.entities.tooltip_combat_base_damage_reduction'));
         var ilevelHeader = normalizeHeaderText(i18n.t('stonehearth_ace:ui.game.entities.tooltip_equipment_ilevel'));

         if (itemQuality > 1 && $details.length > 0) {
            $details.find('.stat').each(function() {
               var $stat = $(this);
               var headerText = normalizeHeaderText($stat.find('.header').first().text());

               if (catalogData.combat_damage && headerText === dmgHeader) {
                  var scaledDmg = scaleStat(catalogData.combat_damage, itemQuality);
                  var diffDmg = scaledDmg - toFiniteNumber(catalogData.combat_damage);
                  if (diffDmg > 0) {
                     var $val = $stat.find('.combatValue').first();
                     $val.text('+' + scaledDmg);
                     $val.after(' (<span class="higherValue">+' + diffDmg + '</span>)');
                  }
               } else if (catalogData.combat_armor && headerText === defHeader) {
                  var scaledArmor = scaleStat(catalogData.combat_armor, itemQuality);
                  var diffArmor = scaledArmor - toFiniteNumber(catalogData.combat_armor);
                  if (diffArmor > 0) {
                     var $armorVal = $stat.find('.combatValue').first();
                     $armorVal.text('+' + scaledArmor);
                     $armorVal.after(' (<span class="higherValue">+' + diffArmor + '</span>)');
                  }
               } else if (catalogData.equipment_ilevel && headerText === ilevelHeader) {
                  var baseIlevel = Math.floor(toFiniteNumber(catalogData.equipment_ilevel) * 10 + 0.5);
                  var scaledIlevel = Math.floor(scaleFloat(catalogData.equipment_ilevel, itemQuality) * 10 + 0.5);
                  var diffIlevel = scaledIlevel - baseIlevel;
                  if (diffIlevel > 0) {
                     var $ilevelVal = $stat.find('.value').first();
                     $ilevelVal.text(scaledIlevel);
                     $ilevelVal.after(' (<span class="higherValue">+' + diffIlevel + '</span>)');
                  }
               }
            });
         }

         if (catalogData.combat_healing && $container.find('.qes-healing-stat').length === 0) {
            var baseHeal = toFiniteNumber(catalogData.combat_healing);
            var scaledHeal = scaleStat(baseHeal, itemQuality);
            var diffHeal = scaledHeal - baseHeal;
            var healHtml = '<div class="stat qes-healing-stat"><span class="header">' + getHealingLabel() + '</span>' +
               '<span class="combatValue">+' + scaledHeal + '</span>' +
               (diffHeal > 0 ? ' (<span class="higherValue">+' + diffHeal + '</span>)' : '') +
               '</div>';

            var $combatDetails = $container.find('.details').filter(function() {
               return $(this).find('.netWorth, .appeal').length === 0;
            }).first();

            if ($combatDetails.length > 0) {
               $combatDetails.append(healHtml);
            } else {
               var detailsBlock = '<div class="details">' + healHtml + '</div>';
               if ($details.length > 0) {
                  $details.before(detailsBlock);
               } else {
                  var $desc = $container.find('.description').first();
                  if ($desc.length > 0) {
                     $desc.after(detailsBlock);
                  } else {
                     $container.children().first().append(detailsBlock);
                  }
               }
            }
         }

         return $container.html();
      };

      return true;
   }

   function formatVanillaCombatRow(label, baseValue, quality) {
      var base = toFiniteNumber(baseValue);
      var scaled = scaleStat(base, quality);
      var diff = scaled - base;
      var bonusHtml = diff > 0 ? ' <span style="color:#77ff77;">(+' + diff + ')</span>' : '';
      return '<span class="combatHeader">' + label + '</span>' +
         '<span class="combatValue">+' + scaled + bonusHtml + '</span>';
   }

   function updateEquipmentTableCell($cell, baseValue, quality) {
      if (!$cell || $cell.length === 0) {
         return;
      }

      // 清理旧的叠加节点，绝不销毁 Ember 1.8 原生 metamorph 锚点
      $cell.find('.qes-stat-value').remove();
      var $origVal = $cell.find('.equipmentDataValue').first();

      var base = toFiniteNumber(baseValue);
      var q = toFiniteNumber(quality);
      if (isNaN(base) || base <= 0 || isNaN(q) || q <= 1) {
         if ($origVal.length > 0) {
            $origVal.show();
         }
         return;
      }

      var scaled = scaleStat(base, q);
      var diff = scaled - base;
      if (diff <= 0) {
         if ($origVal.length > 0) {
            $origVal.show();
         }
         return;
      }

      var $qesDiv = $('<div class="equipmentDataValue qes-stat-value"></div>')
         .html('+' + scaled + ' <span style="font-size:82%; color:#b8ff8a;">(+' + diff + ')</span>');

      if ($origVal.length > 0) {
         $origVal.hide();
         $origVal.after($qesDiv);
      }
   }

   function patchCharacterSheetEquipmentTable() {
      if (!App.StonehearthCitizenCharacterSheetView || App.StonehearthCitizenCharacterSheetView._qesTablePatched) {
         return;
      }

      App.StonehearthCitizenCharacterSheetView._qesTablePatched = true;

      App.StonehearthCitizenCharacterSheetView.reopen({
         _qesUpdateEquipmentTableStats: function() {
            if (this.isDestroyed || this.isDestroying || !this.$()) {
               return;
            }

            var self = this;
            var allEquipment = self.get('all_equipment');
            if (!allEquipment || !allEquipment.length) {
               return;
            }

            radiant.each(allEquipment, function(i, equipmentInfo) {
               if (!equipmentInfo || !equipmentInfo.slotId) {
                  return;
               }

               var $row = self.$('#' + equipmentInfo.slotId);
               if (!$row || $row.length === 0) {
                  return;
               }

               var equipmentPiece = equipmentInfo.equipment;
               var quality = toFiniteNumber(equipmentInfo.quality);
               if (isNaN(quality) || quality <= 1) {
                  quality = extractEntityQuality(equipmentPiece);
               }

               var uri = equipmentInfo.uri || (equipmentPiece && equipmentPiece.get && equipmentPiece.get('uri') ? equipmentPiece.get('uri').__self : null);
               var catalogData = uri && App.catalog ? App.catalog.getCatalogData(uri) : null;
               var entityData = equipmentPiece && equipmentPiece.get ? equipmentPiece.get('uri.entity_data') : null;

               var weaponData = entityData && entityData['stonehearth:combat:weapon_data'];
               var baseDmg = null;
               if (weaponData) {
                  baseDmg = weaponData.range ? weaponData.base_ranged_damage : weaponData.base_damage;
                  if (isNaN(toFiniteNumber(baseDmg))) {
                     baseDmg = weaponData.base_damage || weaponData.base_ranged_damage;
                  }
               }
               if (isNaN(toFiniteNumber(baseDmg)) && catalogData && !isNaN(toFiniteNumber(catalogData.combat_damage))) {
                  baseDmg = catalogData.combat_damage;
               }

               var armorData = entityData && entityData['stonehearth:combat:armor_data'];
               var baseArmor = armorData && !isNaN(toFiniteNumber(armorData.base_damage_reduction))
                  ? armorData.base_damage_reduction
                  : (catalogData && !isNaN(toFiniteNumber(catalogData.combat_armor)) ? catalogData.combat_armor : null);

               var $cells = $row.children('td');
               if ($cells.length >= 4) {
                  updateEquipmentTableCell($cells.eq(2), baseDmg, quality);
                  updateEquipmentTableCell($cells.eq(3), baseArmor, quality);
               }
            });
         },

         _updateEquipmentTooltips: function() {
            this._super();
            this._qesUpdateEquipmentTableStats();
         },

         didInsertElement: function() {
            this._super();
            Ember.run.scheduleOnce('afterRender', this, '_qesUpdateEquipmentTableStats');
         }
      });
   }

   function patchVanillaItemPalette() {
      if (!$.stonehearth || !$.stonehearth.stonehearthItemPalette) {
         return;
      }

      var proto = $.stonehearth.stonehearthItemPalette.prototype;
      if (!proto || proto._qesPatched || typeof proto._getEntityData !== 'function') {
         return;
      }
      proto._qesPatched = true;

      proto._updateItemTooltip = function(itemEl, item) {
         if (itemEl.hasClass('tooltipstered')) {
            return;
         }

         var self = this;
         App.tooltipHelper.createDynamicTooltip(itemEl, function() {
            var translationVars = self._geti18nVariables(item);
            var displayNameTranslated = i18n.t(item.display_name, translationVars);
            var quality = toFiniteNumber(item.item_quality);
            if (isNaN(quality) || quality < 1) {
               quality = 1;
            }

            if (item.deprecated) {
               displayNameTranslated = '<span class="item-tooltip-title item-deprecated">' + displayNameTranslated + '</span>';
            } else if (quality > 1) {
               displayNameTranslated = '<span class="item-tooltip-title item-quality-' + quality + '">' + displayNameTranslated + '</span>';
            }
            var description = '';
            if (item.description) {
               description = i18n.t(item.description, translationVars);
            }

            if (typeof debug_itemPaletteShowItemIds !== 'undefined' && debug_itemPaletteShowItemIds) {
               description = description + '<p>' + self._debugTooltip(item) + '</p>';
            }

            var entity_data = self._getEntityData(item);
            var itemUri = (item.canonical_uri && (item.canonical_uri.__self || item.canonical_uri)) ||
                          (item.uri && (item.uri.__self || item.uri));
            var catalogData = itemUri && App.catalog ? App.catalog.getCatalogData(itemUri) : null;
            if (catalogData && !catalogData.combat_damage && !catalogData.combat_armor && !catalogData.combat_healing && catalogData.root_entity_uri) {
               catalogData = App.catalog.getCatalogData(catalogData.root_entity_uri) || catalogData;
            }

            var combat_info = '';
            var baseDmg = null;
            var weapon_data = entity_data && entity_data['stonehearth:combat:weapon_data'];
            if (weapon_data) {
               baseDmg = weapon_data.range ? weapon_data.base_ranged_damage : weapon_data.base_damage;
               if (isNaN(toFiniteNumber(baseDmg))) {
                  baseDmg = weapon_data.base_damage || weapon_data.base_ranged_damage;
               }
            }
            if (isNaN(toFiniteNumber(baseDmg)) && catalogData && !isNaN(toFiniteNumber(catalogData.combat_damage))) {
               baseDmg = catalogData.combat_damage;
            }
            if (!isNaN(toFiniteNumber(baseDmg)) && toFiniteNumber(baseDmg) > 0) {
               combat_info += formatVanillaCombatRow(
                  i18n.t('stonehearth:ui.game.entities.tooltip_combat_base_damage'),
                  baseDmg,
                  quality
               );
            }

            var baseArmor = null;
            var armor_data = entity_data && entity_data['stonehearth:combat:armor_data'];
            if (armor_data && !isNaN(toFiniteNumber(armor_data.base_damage_reduction))) {
               baseArmor = armor_data.base_damage_reduction;
            } else if (catalogData && !isNaN(toFiniteNumber(catalogData.combat_armor))) {
               baseArmor = catalogData.combat_armor;
            }
            if (!isNaN(toFiniteNumber(baseArmor)) && toFiniteNumber(baseArmor) > 0) {
               combat_info += formatVanillaCombatRow(
                  i18n.t('stonehearth:ui.game.entities.tooltip_combat_base_damage_reduction'),
                  baseArmor,
                  quality
               );
            }

            var baseHeal = null;
            var healing_data = entity_data && entity_data['stonehearth:combat:healing_data'];
            if (healing_data && !isNaN(toFiniteNumber(healing_data.base_healing))) {
               baseHeal = healing_data.base_healing;
            } else if (catalogData && !isNaN(toFiniteNumber(catalogData.combat_healing))) {
               baseHeal = catalogData.combat_healing;
            }
            if (!isNaN(toFiniteNumber(baseHeal)) && toFiniteNumber(baseHeal) > 0) {
               combat_info += formatVanillaCombatRow(
                  getHealingLabel(),
                  baseHeal,
                  quality
               );
            }

            if (combat_info !== '') {
               description = description + '<div class="itemCombatData">' + combat_info + '</div>';
            }

            var extraTip;
            var appeal_data = entity_data !== null ? entity_data['stonehearth:appeal'] : (item.appeal ? { 'appeal': item.appeal } : undefined);
            if (appeal_data) {
               var appeal = radiant.applyItemQualityBonus('appeal', appeal_data['appeal'], quality);
               if (appeal) {
                  extraTip = '<div class="item-appeal-tooltip">' + appeal + '</div>';
               }
            }

            if (item.deprecated) {
               description += '<div class="item-deprecated-tooltip">' + i18n.t('stonehearth:ui.game.entities.tooltip_deprecated') + '</div>';
            }

            if (item.additionalTip) {
               description = description + '<div class="itemAdditionalTip">' + item.additionalTip + '</div>';
            }

            var tooltip = App.tooltipHelper.createTooltip(displayNameTranslated, description, extraTip);
            return $(tooltip);
         });
      };
   }

   function patchVanillaCharacterSheet() {
      if (!App.StonehearthCitizenCharacterSheetView || App.StonehearthCitizenCharacterSheetView._qesPatched) {
         return;
      }

      App.StonehearthCitizenCharacterSheetView._qesPatched = true;
      var protoObj = (typeof App.StonehearthCitizenCharacterSheetView.proto === 'function')
         ? App.StonehearthCitizenCharacterSheetView.proto()
         : App.StonehearthCitizenCharacterSheetView.prototype;
      var components = protoObj && protoObj.components;
      if (components && components['stonehearth:equipment'] && components['stonehearth:equipment']['equipped_items'] && components['stonehearth:equipment']['equipped_items']['*']) {
         components['stonehearth:equipment']['equipped_items']['*']['stonehearth:item_quality'] = {};
      }

      App.StonehearthCitizenCharacterSheetView.reopen({
         _updateEquipmentTooltips: function() {
            var self = this;
            var all_equipment = self.get('all_equipment');
            radiant.each(all_equipment, function(i, equipmentInfo) {
               var equipmentRow = self.$('#' + equipmentInfo.slotId);
               var equipmentPiece = equipmentInfo.equipment;
               if (equipmentRow && equipmentRow.length !== 0) {
                  App.tooltipHelper.createDynamicTooltip(equipmentRow, function() {
                     var quality = extractEntityQuality(equipmentPiece);

                     var title = i18n.t(equipmentInfo.display_name);
                     if (quality > 1) {
                        title = '<span class="item-tooltip-title item-quality-' + quality + '">' + title + '</span>';
                     }

                     var desc = i18n.t(equipmentInfo.description) || '';
                     var uri = equipmentPiece && equipmentPiece.get && equipmentPiece.get('uri') ? equipmentPiece.get('uri').__self : null;
                     var catalogData = uri && App.catalog ? App.catalog.getCatalogData(uri) : null;
                     var combat_info = '';

                     if (catalogData) {
                        if (catalogData.combat_damage) {
                           combat_info += formatVanillaCombatRow(
                              i18n.t('stonehearth:ui.game.entities.tooltip_combat_base_damage'),
                              catalogData.combat_damage,
                              quality
                           );
                        }
                        if (catalogData.combat_armor) {
                           combat_info += formatVanillaCombatRow(
                              i18n.t('stonehearth:ui.game.entities.tooltip_combat_base_damage_reduction'),
                              catalogData.combat_armor,
                              quality
                           );
                        }
                        if (catalogData.combat_healing) {
                           combat_info += formatVanillaCombatRow(
                              getHealingLabel(),
                              catalogData.combat_healing,
                              quality
                           );
                        }
                     }

                     if (combat_info !== '') {
                        desc += '<div class="itemCombatData">' + combat_info + '</div>';
                     }

                     return $('<div class="detailedTooltip"><h2>' + title + '</h2>' + desc + '</div>');
                  });
               }
            });
         }
      });
   }

   var uiPatchesApplied = false;

   function applyUiPatches() {
      if (uiPatchesApplied) {
         return;
      }
      uiPatchesApplied = true;

      var modules = typeof App !== 'undefined' && App.getModuleData ? App.getModuleData() : null;
      var hasAceModule = Boolean(modules && modules.stonehearth_ace);

      // ACE 会注入 App.guiHelper.createUriTooltip；存在 ACE 时严禁覆写原版物品栏与角色面板组件
      if (patchAceTooltips()) {
         patchCharacterSheetEquipmentTable();
         return;
      }

      if (!hasAceModule) {
         patchVanillaItemPalette();
         patchVanillaCharacterSheet();
         patchCharacterSheetEquipmentTable();
      }
   }

   if (typeof App !== 'undefined' && typeof App.waitForGameLoad === 'function') {
      App.waitForGameLoad().then(applyUiPatches);
   } else if (typeof $ === 'function') {
      $(document).ready(applyUiPatches);
   }
})();
