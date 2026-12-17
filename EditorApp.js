import { Vector3 } from './three/three.module.js';
import App from "./SyncModulesApp/App.js";
import ToolSet from "./SyncModulesApp/ToolSet.js";
import ModuleTypes from "./SyncModules/Core/ModuleTypes.js";
import ObjectModule from "./SyncModules/objects/ObjectModule.js";

/**
 * Types the editor can select: primitives, glTFs, ObjectModule and every registered type extending it.
 * Read when picking: types registered later are included.
 * @returns {string[]}
 */
function pickableTypes ( ) {
	const objectTypes = ModuleTypes.list.filter( type => {
		const Module = ModuleTypes.get( type );
		return Module === ObjectModule || Module.prototype instanceof ObjectModule;
	} );

	return [ "PrimitiveModule", "GLTFModule", ...objectTypes ];
}

/**
 * @typedef {import( "./SyncModulesApp/App.js" ).AppContext & {
 * 	stage: import( "./SyncModulesApp/Stage.js" ).default,
 * 	input: import( "./SyncModulesApp/InputRouter.js" ).default,
 * }} EditorContext
 */

/**
 * Editor of the TUI client: creates, selects, moves, duplicates and deletes primitives, moves glTF
 * nodes. Copy of the XR client editor without the XR parts ( avatar, laser, color wheel ).
 *
 * Actions: select ( with a ray ), spawn, delete, duplicate, cycleMode, cyclePrimitive.
 */
export default class EditorApp extends App {
	#tools;

	/** @param {EditorContext} context */
	constructor ( context ) {
		super( context );
	}

	start ( ) {
		super.start( );

		const { session, stage, input } = this;
		this.#tools = new ToolSet( stage );

		/// a selected module removed by a peer
		const registry = session.modulesRegistry;
		this.listen( registry, registry.commands.removeModule, ( { UUID } ) => {
			if ( this.#tools.module?.UUID == UUID ) {
				this.#tools.select( undefined );
			}
		} );

		this.track( input.onPointer( ( event ) => {
			if ( event.source != "mouse" ) {
				this.#tools.pointer( event );
			}
		} ) );
		this.track( input.onAction( "select", ( event ) => this.#select( event ) ) );
		this.track( input.onAction( "spawn", ( event ) => this.#spawn( event ) ) );
		this.track( input.onAction( "delete", ( ) => this.#delete( ) ) );
		this.track( input.onAction( "duplicate", ( ) => this.#duplicate( ) ) );
		this.track( input.onAction( "cycleMode", ( ) => this.#tools.cycleMode( ) ) );
		this.track( input.onAction( "cyclePrimitive", ( ) => this.#cyclePrimitive( ) ) );
	}

	/**
	 * @param {import( "./SyncModulesApp/InputRouter.js" ).ActionEvent} event
	 * @returns {import( "./SyncModulesApp/Picker.js" ).PickResult|undefined}
	 */
	#pick ( event ) {
		if ( event.ray === undefined ) {
			return undefined;
		}

		return this.stage.pick( event.ray, { types: pickableTypes( ), skipLocked: true } );
	}

	/** @param {import( "./SyncModulesApp/InputRouter.js" ).ActionEvent} event */
	#select ( event ) {
		if ( event.source == "mouse" && this.#tools.busy ) {
			return;
		}

		this.#tools.select( this.#pick( event )?.module );
	}

	/**
	 * New primitive 2 m in front of the camera.
	 * @param {import( "./SyncModulesApp/InputRouter.js" ).ActionEvent} event
	 */
	#spawn ( event ) {
		const translation = this.stage.camera.localToWorld( new Vector3( 0, 0, -2 ) ).toArray( );

		const primitive = this.session.addModule( "PrimitiveModule", true, false );
		primitive.updateTransform( { translation, scale: [ 0.1, 0.1, 0.1 ] }, true );
		this.#tools.select( primitive );
	}

	#delete ( ) {
		const module = this.#selectedPrimitive( );
		if ( module === undefined ) {
			return;
		}

		this.#tools.select( undefined );
		this.session.removeModule( module.UUID, true );
	}

	#duplicate ( ) {
		const source = this.#selectedPrimitive( );
		if ( source === undefined ) {
			return;
		}

		const primitive = this.session.addModule( "PrimitiveModule", true, false );
		primitive.updateTransform( source.transform, true );
		primitive.updatePrimitive( source.primitive, true );
		primitive.updateColor( source.color, true );
		this.#tools.select( primitive );
	}

	/**
	 * Sphere -> Cube -> Cone -> Cylinder -> Capsule -> Sphere
	 */
	#cyclePrimitive ( ) {
		const primitive = this.#selectedPrimitive( );
		if ( primitive === undefined ) {
			return;
		}

		const { Sphere, Cube, Cone, Cylinder, Capsule } = primitive.primitiveTypes;
		const cycle = [ Sphere, Cube, Cone, Cylinder, Capsule ];
		const next = cycle[ ( cycle.indexOf( primitive.primitive ) + 1 ) % cycle.length ];
		primitive.updatePrimitive( next, true );
	}

	/** @returns {import( "./SyncModules/objects/PrimitiveModule.js" ).default|undefined} */
	#selectedPrimitive ( ) {
		const module = this.#tools.module;
		return module?.type == "PrimitiveModule" ? module : undefined;
	}
}
