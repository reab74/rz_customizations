// Copyright (c) 2024, Frappe Technologies and contributors
// For license information, please see license.txt

frappe.ui.form.on('Estimate', {
    refresh: function(frm) {
        // Add Create Quotation button
        if (frm.doc.docstatus === 1 && !frm.doc.quotation) {
            frm.add_custom_button(__('Create Quotation'), function() {
                frappe.model.open_mapped_doc({
                    method: "rz_customizations.rz_customizations.doctype.estimate.estimate.make_quotation",
                    frm: frm
                });
            }, __('Create'));
        }
        
        // Add button to view linked quotation
        if (frm.doc.quotation) {
            frm.add_custom_button(__('View Quotation'), function() {
                frappe.set_route("Form", "Quotation", frm.doc.quotation);
            });
        }
        
        // Set status indicator colors
        if (frm.doc.status === "Quotation Created") {
            frm.page.set_indicator(__("Quotation Created"), "green");
        } else if (frm.doc.status === "Submitted") {
            frm.page.set_indicator(__("Submitted"), "blue");
        }
    },
    
    margin_percentage: function(frm) {
        // Apply margin to all items when header margin is changed
        frm.doc.items.forEach(function(item) {
            if (!item.margin_percentage) {
                frappe.model.set_value(item.doctype, item.name, 'margin_percentage', frm.doc.margin_percentage);
            }
        });
        frm.refresh_field('items');
    }
});

frappe.ui.form.on('Estimate Item', {
    item_code: function(frm, cdt, cdn) {
        let item = locals[cdt][cdn];
        if (item.item_code) {
            // Fetch last purchase rate or valuation rate as estimated cost
            frappe.call({
                method: "frappe.client.get_value",
                args: {
                    doctype: "Item",
                    filters: {name: item.item_code},
                    fieldname: ["valuation_rate", "last_purchase_rate"]
                },
                callback: function(r) {
                    if (r.message) {
                        let cost = r.message.last_purchase_rate || r.message.valuation_rate || 0;
                        frappe.model.set_value(cdt, cdn, 'estimated_unit_cost', cost);
                    }
                }
            });
        }
    },
    
    qty: function(frm, cdt, cdn) {
        calculate_item_totals(frm, cdt, cdn);
    },
    
    estimated_unit_cost: function(frm, cdt, cdn) {
        calculate_item_totals(frm, cdt, cdn);
    },
    
    margin_percentage: function(frm, cdt, cdn) {
        calculate_item_totals(frm, cdt, cdn);
    }
});

function calculate_item_totals(frm, cdt, cdn) {
    let item = locals[cdt][cdn];
    
    // Calculate total cost
    item.estimated_total_cost = flt(item.qty) * flt(item.estimated_unit_cost);
    
    // Calculate margin
    let margin_pct = item.margin_percentage || frm.doc.margin_percentage || 0;
    item.margin_amount = flt(item.estimated_total_cost) * flt(margin_pct) / 100;
    
    // Calculate rate and amount
    item.rate = flt(item.estimated_unit_cost) + (flt(item.margin_amount) / flt(item.qty));
    item.amount = flt(item.estimated_total_cost) + flt(item.margin_amount);
    
    frm.refresh_field('items');
    
    // Recalculate document totals
    calculate_document_totals(frm);
}

function calculate_document_totals(frm) {
    let total_cost = 0;
    let total_margin = 0;
    let total_price = 0;
    
    frm.doc.items.forEach(function(item) {
        total_cost += flt(item.estimated_total_cost);
        total_margin += flt(item.margin_amount);
        total_price += flt(item.amount);
    });
    
    frm.set_value('total_estimated_cost', total_cost);
    frm.set_value('total_margin_amount', total_margin);
    frm.set_value('total_estimated_price', total_price);
}
